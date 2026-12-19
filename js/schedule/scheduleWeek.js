// js/schedule/scheduleWeek.js

class scheduleWeek {
    constructor() {
        this.schedulePageContainer = document.querySelector('#schedule .pageContent')
    }

    init() {
        this.renderWeek()
        this.eventListeners()
        this.updateBtnsList()
    }

    eventListeners() {
        document.querySelectorAll('#schedule .btnsList button').forEach((btn, i) => {
            btn.addEventListener('click', () => {
                // i === 0: показать все дни (Пн-Вс), иначе показать конкретный день (i - 1)
                this.filterSchedule(i === 0 ? [0, 1, 2, 3, 4, 5, 6] : [i - 1])
            })
        })
    }

    updateBtnsList() {
        const btnsList = document.querySelector('#schedule .page-header-btns .btnsList.topNav')
        if (!btnsList) return
        
        btnsList.querySelectorAll('button').forEach((btn, i) => {
            const text = btn.textContent.trim()
            if (text === 'all' || text === 'day-1') {
                btn.textContent = window.translator?.translate('all') || 'All'
            } else {
                btn.textContent = window.translator?.translate('day' + (i - 1)) || `Day ${i - 1}`
            }
        })
    }

    filterSchedule(days = []) {
        const dayCards = document.querySelectorAll('.scheduleDayDiv')
        dayCards.forEach(card => {
            if (days.includes(Number(card.dataset.day))) {
                card.classList.remove('hidden')
            } else {
                card.classList.add('hidden')
            }
        })
    }

    renderWeek() {
        this.schedulePageContainer.innerHTML = ''

        const today = window.scheduleCore._getSafeDate()
        
        const monday = new Date(today)
        const dayOfWeek = today.getDay()
        const diff = today.getDate() - dayOfWeek + (dayOfWeek === 0 ? -6 : 1)
        monday.setDate(diff)
        monday.setHours(0, 0, 0, 0)

        // подготовка погоды
        const weatherMap = {}
        if (window.weatherManager?.forecast?.daily?.time) {
            window.weatherManager.forecast.daily.time.forEach((time, i) => {
                const forecastDate = new Date(time * 1000)
                const dateKey = `${forecastDate.getFullYear()}-${String(forecastDate.getMonth() + 1).padStart(2, '0')}-${String(forecastDate.getDate()).padStart(2, '0')}`
                weatherMap[dateKey] = {
                    min: window.weatherManager.forecast.daily.temperature_2m_min[i],
                    max: window.weatherManager.forecast.daily.temperature_2m_max[i],
                    code: window.weatherManager.forecast.daily.weather_code[i],
                }
            })
        }

        for (let i = 0; i < 7; i++) {
            const dayDate = new Date(monday)
            dayDate.setDate(monday.getDate() + i)
            
            // преобразование JS нумерации дней недели в нормальную (вс == 0 -> вс == 6)
            const settingsDayIndex = (dayDate.getDay() + 6) % 7
            
            const schedule = window.scheduleCore.getDaySchedule(settingsDayIndex, dayDate)

            const isToday = (dayDate.toDateString() === today.toDateString())
            const dateKey = `${dayDate.getFullYear()}-${String(dayDate.getMonth() + 1).padStart(2, '0')}-${String(dayDate.getDate()).padStart(2, '0')}`
            const weather = weatherMap[dateKey]

            const dayDiv = document.createElement('div')
            dayDiv.className = 'scheduleDayDiv'
            dayDiv.dataset.day = settingsDayIndex
            
            if (isToday) dayDiv.classList.add("today")
            if (schedule.isOverride) dayDiv.classList.add("modified-day") // подсветка дней с правками

            const dayHD = document.createElement('div')
            dayHD.className = 'scheduleDayHeader'

            const dayH = document.createElement('h2')
            dayH.className = 'scheduleDayTitle'
            const dateStr = `${String(dayDate.getDate()).padStart(2, '0')}.${String(dayDate.getMonth() + 1).padStart(2, '0')}`
            const dayName = window.translator?.translate('day' + settingsDayIndex) || `День ${settingsDayIndex}`
            const todayStr = window.translator?.translate('today') || 'Сегодня'
            
            dayH.textContent = `${dayName} — ${isToday ? todayStr : dateStr}`

            const dayW = document.createElement('div')
            dayW.className = 'scheduleDayButtons'
            
            dayW.innerHTML = `<button class="scheduleDayMoreBtn"><img src="img/ui/more.svg" alt="more"></button>`

            dayHD.append(dayH, dayW)

            const dayContainer = document.createElement('div')
            dayContainer.className = 'scheduleContainer'

            dayDiv.append(dayHD, dayContainer)

            // Рендер уроков
            if (schedule.lessons.length > 0) {
                schedule.lessons.forEach((lesson, j) => {
                    const card = window.scheduleCore.createLessonCard(lesson, schedule.bells[j], schedule.lessonOverrides[j])
                    dayContainer.appendChild(card)
                })
            } else {
                const empty = document.createElement('p')
                empty.className = 'emptyState'
                empty.textContent = schedule.isDayOff ? 'Выходной' : 'Нет уроков'
                dayContainer.appendChild(empty)
            }

            this.schedulePageContainer.appendChild(dayDiv)
        }

        if (!this.schedulePageContainer.children.length) {
            const empty = document.createElement('p')
            empty.className = 'emptyState'
            empty.textContent = 'Расписание пока пусто. Откройте редактор и добавьте уроки.'
            this.schedulePageContainer.appendChild(empty)
        }
    }

    scrollTo(dayIndex) {
        if (document.querySelector('.page.active')?.id !== 'schedule') {
            window.changePage('schedule')
        }

        requestAnimationFrame(() => {
            const container = document.querySelector('#schedule')
            if (!container) return
            
            const days = container.querySelectorAll('.scheduleDayDiv')
            
            // если индекс не передан, вычисляем текущий день недели (0 == пн, 6 == вс)
            const targetIdx = dayIndex !== undefined ? dayIndex : (new Date().getDay() + 6) % 7
            const targetDay = days[targetIdx]
            
            if (targetDay) {
                let scrollTop = targetDay.offsetTop
                const computedStyle = getComputedStyle(container)
                const ds = parseFloat(computedStyle.getPropertyValue('--ds')) || 0
                const areaTop = parseFloat(computedStyle.getPropertyValue('--area-top')) || 0

                scrollTop -= (ds + areaTop + 175)

                container.scrollTo({
                    top: Math.max(0, scrollTop), // защита от отрицательного скролла
                    behavior: 'smooth'
                })
            }
        })
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.scheduleWeek = new scheduleWeek()
    window.scheduleWeek.init()
})