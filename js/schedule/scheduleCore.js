// js/schedule/scheduleCore.js

class day {
    constructor(date, settings = {}) {
        this.date = null
        this.settings = settings
        this.schedule = null

        this.initDate(date)
        this.initSchedule()
    }

    initDate(date) {
        if (!Array.isArray(date) || date.length < 3) {
            throw new TypeError('Expected date as [year, month, day]')
        }
        const [year, month, day] = date
        this.date = new Date(year, month - 1, day)
    }

    initSchedule() {
        const dayIndex = (this.date.getDay() + 6) % 7
        this.schedule = window.scheduleCore.getDaySchedule(dayIndex, this.date)
    }
}
window.day = day

// тест
const ovrds = {}

class scheduleCore {
    constructor() {
        if (window.timeMgr && typeof window.timeMgr.getCurrentTime === 'function') {
            window.timeMgr.getCurrentTime()
        }

        this.overrides = {}
        this.rebuildOverridesFromCache()

        const currentDate = this._getSafeDate()
        const dayIndex = (currentDate.getDay() + 6) % 7
        this.today = this.getDaySchedule(dayIndex, currentDate)
    }

    // защита от числа вместо даты
    _getSafeDate() {
        const current = window.timeMgr?.current
        if (current && typeof current.date === 'number' && typeof current.month === 'number') {
            const year = current.year !== undefined ? current.year : new Date().getFullYear()
            return new Date(year, current.month, current.date)
        }
        return new Date()
    }

    _getSourcesSettings() {
        const value = settingsManager.get('scheduleSources')
        const result = (value && typeof value === 'object') ? value : {}
        if (!Array.isArray(result.sources)) result.sources = []
        if (!result.cache || typeof result.cache !== 'object') result.cache = {}
        return result
    }

    _isDateKey(key) {
        return /^\d{4}-\d{2}-\d{2}$/.test(key)
    }

    // Достаёт объект замен из ответа источника и отбрасывает мусор
    _extractOverrides(parsed) {
        const raw = parsed?.overrides || parsed
        if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return null

        const clean = {}
        for (const [dateKey, value] of Object.entries(raw)) {
            if (this._isDateKey(dateKey) && value && typeof value === 'object') {
                clean[dateKey] = value
            }
        }
        return clean
    }

    // Объединяет замены: при конфликте побеждает более поздний источник в списке
    _mergeOverrides(target, incoming) {
        for (const [dateKey, override] of Object.entries(incoming)) {
            const next = JSON.parse(JSON.stringify(override))
            const prev = target[dateKey]

            if (!prev) {
                target[dateKey] = next
                continue
            }

            const merged = { ...prev, ...next }
            const bothObjects = prev.lessons && next.lessons
                && !Array.isArray(prev.lessons) && !Array.isArray(next.lessons)
            if (bothObjects) merged.lessons = { ...prev.lessons, ...next.lessons }

            target[dateKey] = merged
        }
    }

    // Собирает this.overrides из кэша в порядке списка источников
    rebuildOverridesFromCache() {
        const { sources, cache } = this._getSourcesSettings()
        const result = {}

        sources.forEach(source => {
            const entry = cache[source.url]
            if (entry?.data) this._mergeOverrides(result, entry.data)
        })

        this.overrides = result
    }

    async _fetchSource(url, timeoutMs = 8000) {
        const controller = new AbortController()
        const timer = setTimeout(() => controller.abort(), timeoutMs)
        try {
            const response = await fetch(url, { signal: controller.signal, cache: 'no-store' })
            if (!response.ok) throw new Error(`HTTP ${response.status}`)
            return await response.json()
        } finally {
            clearTimeout(timer)
        }
    }

    // Загружает все источники и обновляет кэш. Если загрузка не удалась, остаётся старый кэш
    async loadSources() {
        const settings = this._getSourcesSettings()
        const { sources, cache } = settings

        // Чистим кэш от источников, которых уже нет в списке
        const urls = new Set(sources.map(source => source.url))
        Object.keys(cache).forEach(url => { if (!urls.has(url)) delete cache[url] })

        if (navigator.onLine !== false) {
            await Promise.all(sources.map(async source => {
                try {
                    const parsed = await this._fetchSource(source.url)
                    const data = this._extractOverrides(parsed)
                    if (!data) throw new Error('Неверный формат')
                    cache[source.url] = { name: source.name, data, updatedAt: Date.now() }
                } catch (error) {
                    console.warn(`scheduleCore: источник «${source.name}» недоступен, используется кэш`, error)
                }
            }))
        }

        settingsManager.set('scheduleSources', settings)
        this.rebuildOverridesFromCache()
        window.appScheduleChanged?.()
    }

    getNextWeekday(targetWeekday, { includeToday = false } = {}) {
        if (!Number.isInteger(targetWeekday) || targetWeekday < 1 || targetWeekday > 7) {
            throw new RangeError('targetWeekday некоректен')
        }

        const rawDate = window?.timeMgr?.current?.date
        const baseDate = rawDate instanceof Date ? rawDate : new Date(rawDate)

        if (Number.isNaN(baseDate.getTime())) {
            throw new Error('Некорректная дата в window.timeMgr.current.date')
        }

        const currentWeekday = baseDate.getDay() || 7

        let diff = (targetWeekday - currentWeekday + 7) % 7
        if (diff === 0 && !includeToday) {
            diff = 7
        }

        const resultDate = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate() + diff)

        return {
            day: resultDate.getDate(),
            month: resultDate.getMonth() + 1, // 01-12
            year: resultDate.getFullYear(),
            date: resultDate,
        }
    }

    getDaySchedule(weekdayIndex, dateObj = null, settings) {
        const overrides = this.overrides || {} // settingsManager.get('schedule.overrides') || {}

        const defaultLessons = settingsManager.get('schedule.daySchedules')?.[weekdayIndex] || []
        const defaultSchemaName = settingsManager.get('schedule.daySchemas')?.[weekdayIndex]
        
        let lessons = [...defaultLessons]
        let schemaName = defaultSchemaName
        let isDayOff = false
        let isOverride = false
        
        // Массив для отслеживания того, был ли конкретный урок перезаписан
        let lessonOverrides = Array.from({ length: lessons.length }, () => false)

        if (settings?.thisWeek === true) {
            dateObj = this.getNextWeekday(weekdayIndex).date
        }

        function parseLessonKey(key) {
            if (typeof key === "number") {
                return Number.isInteger(key) ? key : null
            }
            const normalized = String(key).replace(/^k/i, "")
            if (!/^\d+$/.test(normalized)) return null
            return parseInt(normalized, 10)
        }

        if (dateObj) {
            const dateKey = this._formatDateKey(dateObj)
            const override = overrides[dateKey]

            if (override) {
                if (override.isDayOff) {
                    isDayOff = true
                    lessons = []
                    lessonOverrides = []
                    isOverride = true // Выходной заменяет и уроки, и звонки всего дня
                } else {
                    let lessonsChanged = false
                    let bellsChanged = false

                    if (override.schemaName !== undefined && override.schemaName !== schemaName) {
                        schemaName = override.schemaName
                        bellsChanged = true
                    }

                    if (override.lessons !== undefined) {
                        lessonsChanged = true
                        
                        // lessonOverrides достаточно длинный для новых индексов
                        const maxLen = Math.max(lessons.length, Array.isArray(override.lessons) ? override.lessons.length : 0)
                        if (lessonOverrides.length < maxLen) {
                            const oldLen = lessonOverrides.length
                            lessonOverrides.length = maxLen
                            for (let i = oldLen; i < maxLen; i++) {
                                lessonOverrides[i] = false
                            }
                        }

                        if (Array.isArray(override.lessons)) {
                            const nextLessons = [...lessons]
                            lessons.forEach((lessonKey, index) => {
                                if (lessonKey !== null && lessonKey !== undefined) {
                                    lessonOverrides[index] = true

                                    //if (override.lessons[index] === null) lessonOverrides[index] = 'del'
                                }
                            })
                            lessons = override.lessons
                        } else if (typeof override.lessons === "object") {
                            for (const [indexStr, lessonKey] of Object.entries(override.lessons)) {
                                const parsedKey = parseLessonKey(indexStr)
                                if (parsedKey === null || parsedKey < 1) continue
                                const index = parsedKey - 1
                                if (index >= lessons.length) lessons.length = index + 1
                                lessons[index] = lessonKey
                                lessonOverrides[index] = true
                            }
                        }
                    }

                    // Определение статуса перезаписи для всего дня
                    if (lessonsChanged && bellsChanged) {
                        isOverride = true
                    } else if (lessonsChanged) {
                        isOverride = 'lessons'
                    } else if (bellsChanged) {
                        isOverride = 'bells'
                    }
                }
            }
        }

        const bellSchema = schemaName ? (settingsManager.get('schedule.bellSchemas')?.[schemaName] || []) : []
        const bells = bellSchema.slice(0, lessons.length)

        return { 
            lessons, 
            bells,
            lessonOverrides, // Новый массив: true, если урок был перезаписан
            isOverride,      // true (полная замена/выходной), 'lessons', 'bells' или false
            isDayOff
        }
    }

    _formatDateKey(date) {
        const year = date.getFullYear()
        const month = String(date.getMonth() + 1).padStart(2, '0')
        const day = String(date.getDate()).padStart(2, '0')
        return `${year}-${month}-${day}`
    }

    refresh() {
        const currentDate = this._getSafeDate()
        const dayIndex = (currentDate.getDay() + 6) % 7
        this.today = this.getDaySchedule(dayIndex, currentDate)
    }

    getNextSchoolDay(startDateInput = null) {
        let startDate = (startDateInput instanceof Date) ? startDateInput : this._getSafeDate()

        for (let offset = 1; offset <= 14; offset++) {
            const nextDate = new Date(startDate)
            nextDate.setDate(startDate.getDate() + offset)
            
            const dayIndex = (nextDate.getDay() + 6) % 7
            const schedule = this.getDaySchedule(dayIndex, nextDate)
            
            if (!schedule.isDayOff && schedule.lessons.length > 0 && schedule.bells.length >= schedule.lessons.length) {
                return { date: nextDate, day: dayIndex, offset, schedule }
            }
        }
        return null
    }

    getTomorrow() {
        const currentDate = this._getSafeDate()
        return this.getNextSchoolDay(currentDate)?.schedule || { lessons: [], bells: [], lessonOverrides: [], isOverride: false, isDayOff: true }
    }

    createLessonCard(lessonKey, bells, modified = false) {
        const lessonData = lessonKey ? settingsManager.get(`schedule.lessons.${lessonKey}`) : null
        
        const cardContainer = document.createElement('div')
        cardContainer.className = 'lessonCardContainer'
        if (modified) cardContainer.classList.add('override_add')

        const card = document.createElement('div')
        card.className = 'lessonCard'
        if (lessonKey === 'free' || lessonKey === 'cancelled') {
            card.classList.add('cancelled-lesson')
        }

        const left = document.createElement('div')
        left.className = 'lessonLeft'
        const name = document.createElement('b')
        name.className = 'lessonName'
        
        let displayName = lessonData?.name ?? lessonKey
        if (lessonKey === 'free' || lessonKey === 'cancelled') {
            displayName = 'Окно'
        } else if (!lessonData && lessonKey) {
            displayName = lessonKey
        }
        name.textContent = displayName
        
        const time = document.createElement('p')
        time.className = 'lessonTime'
        time.textContent = bells ? bells.join(' - ') : ''
        left.append(name, time)

        const right = document.createElement('div')
        right.className = 'lessonRight'
        const place = document.createElement('p')
        place.textContent = lessonData?.place ?? (lessonKey === 'free' || lessonKey === 'cancelled' ? '-' : '')
        
        const teacher = document.createElement('p')
        const teacherRaw = lessonData?.teacher ?? ''
        teacher.textContent = teacherRaw
        
        const teacherArr = teacherRaw.trim().split(/\s+/)
        if (teacherArr.length === 3) {
            teacher.textContent = `${teacherArr[0][0]}. ${teacherArr[1][0]}. ${teacherArr[2]}`
        }
        right.append(place, teacher)

        card.append(left, right)
        cardContainer.appendChild(card)

        if (lessonKey && lessonKey !== 'free' && lessonKey !== 'cancelled') {
            card.style.cursor = 'pointer'
            card.addEventListener('click', () => {
                if (window.lessonInfoPage) {
                    window.lessonInfoPage.lesson = lessonKey
                    window.lessonInfoPage.renderLesson()
                }
                if (typeof window.changePage === 'function') {
                    window.changePage('lessonInfo', lessonKey)
                }
            })
        } else {
            card.style.opacity = '0.6'
        }

        return cardContainer
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.scheduleCore = new scheduleCore()
    
    window.appScheduleChanged = () => {
        window.scheduleCore.refresh()
        window.scheduleWeek?.renderWeek()
        window.lessonsPage?.renderLessonsList()
        window.aodPage?.update()
        if (window.scheduleNow) window.scheduleNow.mode = null
        window.timeMgr?.updateTimer()
    }
    
    window.scheduleCore.loadSources()
})