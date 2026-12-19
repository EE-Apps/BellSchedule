// js/time.js

class timeMgr {
    constructor() {
        this.currentTime
        this.current = {}
        this.els = {
            mainClock: document.querySelector('#now .page-header h1'),
            mainBreak: document.querySelector('#now .page-header h3'),
            weatherCard:        document.getElementById('weatherCard'),
            weatherTitle:       document.querySelector('#weatherCard b'),
            weatherIcon:        document.querySelector('#weatherCard #weatherIcon'),
            weatherTemperature: document.querySelector('#weatherCard #weatherTemperature'),
            weatherTime:        document.querySelector('#weatherCard #weatherDescr'),
            cardBreak:          document.querySelector('#breakCard p'),
            breakCard:          document.querySelector('#breakCard'),
        }

        this.init()
    }

    init() {
        this.getCurrentTime()
        this.current = {
            day: this.getWeekday(),
            date: this.currentTime.getDate(),
            month: this.currentTime.getMonth(),
            year: this.currentTime.getFullYear(),
            date: this.currentTime,
        }
    }

    getCurrentTime() {
        const realNow = Date.now();
        let nextTime;

        if (window.fakeStartTime) {
            const fakeStartMs =
                window.fakeStartTime instanceof Date
                    ? window.fakeStartTime.getTime()
                    : new Date(window.fakeStartTime).getTime();

            if (!Number.isNaN(fakeStartMs)) {
                if (typeof this._fakeAnchorRealMs !== 'number' || this._fakeStartSource !== window.fakeStartTime) {
                    this._fakeAnchorRealMs = realNow;
                    this._fakeAnchorFakeMs = fakeStartMs;
                    this._fakeStartSource = window.fakeStartTime;
                }
                nextTime = new Date(this._fakeAnchorFakeMs + (realNow - this._fakeAnchorRealMs));
            } else {
                nextTime = new Date(realNow);
            }
        } else {
            this._fakeAnchorRealMs = undefined;
            this._fakeAnchorFakeMs = undefined;
            this._fakeStartSource = undefined;
            nextTime = new Date(realNow);
        }

        this.currentTime = nextTime;

        const day = this.getWeekday(this.currentTime);
        if (this.current.day !== undefined && this.current.day !== day) {
            this.current.day = day;
            this.current.date = this.currentTime.getDate();
            this.current.month = this.currentTime.getMonth();
            window.scheduleCore?.refresh();
            window.scheduleWeek?.renderWeek();
            if (window.scheduleNow) window.scheduleNow.mode = null;
        }

        return this.currentTime;
    }

    // 0 = понедельник ... 6 = воскресенье
    // (в отличие от Date.getDay(), где 0 = воскресенье — из-за этого расхождения
    // приложение падало по воскресеньям)
    getWeekday(date = this.currentTime) {
        return (date.getDay() + 6) % 7
    }

    stringToTime(timeString) {
        const [hours, minutes, seconds = 0] = timeString.split(':').map(Number);
        const date = new Date(this.currentTime || Date.now())
        date.setHours(hours, minutes, seconds, 0)
        return (date.getTime())
    }

    getCurrentData() {
        const bells = window.scheduleCore.today.bells
        const ct = this.currentTime.getTime()
        let isLessonFound = false
        this.current.nextLesson = null
        this.current.lesson = null

        const bellsInMs = bells.map(lesson => [
            this.stringToTime(lesson[0]),
            this.stringToTime(lesson[1])
        ])

        bellsInMs.forEach((lessonBells, i) => {
            const [start, end] = lessonBells

            if (ct >= start && ct <= end) {
                this.current.lesson = {
                    num: i,
                    start: start,
                    end: end,
                }
                this.current.isLesson = true
                this.current.nextBell = end
                isLessonFound = true
            }

            if (ct < start && (i === 0 || ct > bellsInMs[i - 1][1])) {
                this.current.nextLesson = {
                    num: i,
                    start: start,
                    end: end,
                    name: window.settings.schedule.lessons[window.scheduleCore.today.lessons[i]]?.name || window.scheduleCore.today.lessons[i] || '',
                }
            }
        })

        if (!isLessonFound) {
            this.current.isLesson = false

            const bellsFlat = bellsInMs.flat()
            const nextBellTime = bellsFlat.find(bellTime => ct < bellTime)

            this.current.nextBell = nextBellTime || null
        }

        // ещё не наступил первый урок за сегодня
        this.current.beforeFirstLesson = bellsInMs.length > 0 && ct < bellsInMs[0][0]
    }

    breakLength(currentLessonNum) {
        const bells = window.scheduleCore?.today?.bells
        const currentBell = bells?.[currentLessonNum]
        const nextBell = bells?.[currentLessonNum + 1]
        if (!currentBell || !nextBell) return 0
        return Math.round((this.stringToTime(nextBell[0]) - this.stringToTime(currentBell[1])) / (1000 * 60))
    }

    getDateForDayOffset(dayOffset = 0, timeString = null) {
        const base = new Date(this.currentTime || Date.now())
        base.setDate(base.getDate() + dayOffset)

        if (timeString) {
            const [hours, minutes, seconds = 0] = timeString.split(':').map(Number)
            base.setHours(hours, minutes, seconds, 0)
        }

        return base
    }

    resolveScheduleDayOffset() {
        const scheduleCore = window.scheduleCore
        const currentDay = this.current?.day
        if (!scheduleCore || typeof currentDay !== 'number') return 0

        // Если scheduleCore хранит день загруженного расписания — используем его
        const activeDay = scheduleCore.today?.day ?? scheduleCore.activeDay
        if (typeof activeDay === 'number' && activeDay !== currentDay) {
            return (activeDay - currentDay + 7) % 7
        }

        // На случай, когда today уже пуст (выходной/конец недели), а nextSchoolDay задан
        if (!scheduleCore.today?.bells?.length && typeof scheduleCore.getNextSchoolDay === 'function') {
            const nextSchoolDay = scheduleCore.getNextSchoolDay(currentDay)
            if (nextSchoolDay && typeof nextSchoolDay.day === 'number') {
                const diff = (nextSchoolDay.day - currentDay + 7) % 7
                return diff === 0 ? 7 : diff
            }
        }

        return 0
    }

    updateWeather(when = 'after', dayOffset = null) {
        const t = window.translator
        const weatherMgr = window.weatherManager
        const scheduleCore = window.scheduleCore
        const nextSchoolDay = (!scheduleCore?.today?.bells?.length && typeof scheduleCore?.getNextSchoolDay === 'function')
            ? scheduleCore.getNextSchoolDay(this.current?.day)
            : null
        const bells = scheduleCore?.today?.bells?.length
            ? scheduleCore.today.bells
            : (nextSchoolDay?.schedule?.bells || [])

        if (this.els.weatherTitle && t) {
            this.els.weatherTitle.textContent = t.translate('weather')
        }

        if (!weatherMgr) {
            this.els.weatherCard?.classList.add('hidden')
            return
        }

        const resolvedOffset = typeof dayOffset === 'number'
            ? dayOffset
            : this.resolveScheduleDayOffset()

        const isBefore = when === 'before'
        const targetTimeStr = bells.length
            ? (isBefore ? bells[0][0] : bells[bells.length - 1][1])
            : null

        const forecastDate = this.getDateForDayOffset(resolvedOffset, targetTimeStr)

        const forecast = weatherMgr.forecastAtTime?.(forecastDate)
        if (!forecast) {
            this.els.weatherCard?.classList.add('hidden')
            return
        }

        this.els.weatherCard?.classList.remove('hidden')

        if (this.els.weatherTemperature) {
            const temp = forecast.temperature
            this.els.weatherTemperature.textContent = typeof temp === 'number'
                ? `${Math.round(temp)}°`
                : (temp ?? '')
        }

        if (this.els.weatherIcon && typeof weatherMgr.weatherIcon === 'function') {
            const iconName = weatherMgr.weatherIcon(forecast.code)
            if (iconName) {
                this.els.weatherIcon.src = `img/weather/${iconName}.webp`
            }
        }

        if (this.els.weatherTime && t) {
            if (!targetTimeStr) {
                this.els.weatherTime.textContent = t.translate('now') || ''
            } else {
                const suffix = t.translate(isBefore ? 'before_lessons' : 'after_lessons')
                const dayPrefix = resolvedOffset > 0 && typeof nextSchoolDay?.day === 'number'
                    ? `${t.translate('day' + nextSchoolDay.day).toLowerCase()}, `
                    : ''
                this.els.weatherTime.textContent = `${dayPrefix}${t.translate('in')} ${targetTimeStr} - ${suffix}`
            }
        }
    }

    updateCurrentInfo() {
        // уроки на сегодня закончились (или сегодня их вообще нет, например выходной)
        if (!this.current.nextBell) {
            const nextSchoolDay = window.scheduleCore.getNextSchoolDay(this.current.day)
            const dayOffset = nextSchoolDay
                ? ((nextSchoolDay.day - this.current.day + 7) % 7 || 7)
                : 0
            this.els.mainClock.textContent = nextSchoolDay
                ? `${window.translator.translate('next')} ${window.translator.translate('day' + nextSchoolDay.day).toLowerCase()}`
                : 'Занятий пока нет'
            this.els.mainBreak.textContent = ''
            this.els.weatherCard.classList.remove('hidden')
            this.els.breakCard.classList.add('hidden')
            this.updateWeather('before', dayOffset)
            window.scheduleNow.setMode('tomorrow', nextSchoolDay?.schedule, nextSchoolDay ? window.translator.translate('day' + nextSchoolDay.day) : 'Далее')
            return
        } else {
            if (this.els.breakCard?.classList.contains('hidden')) this.els.breakCard.classList.remove('hidden')
        }

        window.scheduleNow.setMode(this.current.beforeFirstLesson ? 'today' : 'next')

        const diffMs = this.current.nextBell - this.currentTime.getTime()
        const totalSeconds = Math.max(0, Math.floor(diffMs / 1000))

        const hours = Math.floor(totalSeconds / 3600)
        const hoursString = hours > 0 ? `${String(hours).padStart(2, '0')}:` : ''
        const minutes = Math.floor(totalSeconds / 60 % 60)
        const seconds = totalSeconds % 60

        this.els.mainClock.textContent = `${hoursString}${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`

        if (this.current.isLesson == true) {
            const currentLessonNum = this.current.lesson.num
            if (currentLessonNum + 1 < window.scheduleCore.today.lessons.length) {
                this.els.mainBreak.textContent = window.translator.translate('before_break_with') + this.breakLength(currentLessonNum) + ' ' + window.translator.translate('minutes')
                if (!this.els.weatherCard?.classList.contains('hidden')) this.els.weatherCard.classList.add('hidden')

                this.els.cardBreak.textContent = window.translator.translate('next') + ': ' + this.breakLength(currentLessonNum) + ' ' + window.translator.translate('minutes')
            } else {
                this.els.mainBreak.textContent = window.translator.translate('before_end_of_lessons')
                this.els.weatherCard.classList.remove('hidden')
                this.updateWeather()
            }
        } else {
            this.els.mainBreak.textContent = ''
            if (this.current.beforeFirstLesson) {
                this.els.weatherCard.classList.remove('hidden')
                this.updateWeather('before')
            } else {
                const nextLessonNum = this.current.nextLesson?.num
                if (nextLessonNum === undefined) return
                if (!this.els.weatherCard?.classList.contains('hidden')) this.els.weatherCard.classList.add('hidden')
                this.els.mainBreak.textContent = window.translator.translate('before') + ' ' + this.current.nextLesson?.name
                this.els.cardBreak.innerHTML =  translator.translate('now')  + ': ' + this.breakLength(nextLessonNum - 1) + ' ' + translator.translate('minutes') + '<br>' +
                                                translator.translate('next') + ': ' + this.breakLength(nextLessonNum)     + ' ' + translator.translate('minutes')
            }
        }
    }

    updateTimer() {
        this.getCurrentTime()

        this.getCurrentData()
        window.aodPage?.update()
        window.scheduleNow.updateNextLessons()
        this.updateCurrentInfo()
    }

    formatLocalDate(date) {
        const y = date.getFullYear()
        const m = String(date.getMonth() + 1).padStart(2, '0')
        const d = String(date.getDate()).padStart(2, '0')
        return `${y}-${m}-${d}`
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.timeMgr = new timeMgr()

    setInterval(() => {
        window.timeMgr.updateTimer()
    }, 1000);
})
