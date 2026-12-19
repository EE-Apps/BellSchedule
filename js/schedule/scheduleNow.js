// js/schedule/scheduleNow.js

class scheduleNow {
    constructor() {
        this.nextLessonsContainer = document.getElementById('nextLessons')
        this.headerEl = document.querySelector('#nextLessonsNowCard b')
        this.mode = null // 'next' | 'today' | 'tomorrow'

        this.init()
    }

    init() {
        this.addListeners()
    }

    addListeners() {
        const container = document.getElementById('nextLessonsNowCard')
        document.getElementById('collapseDoneLessons').addEventListener('click', () => {
            container.classList.toggle('collapsedDoneLessons')
        })

        this.headerEl.addEventListener('click', () => {
            window.scheduleWeek.scrollTo()
        })
    }

    renderList(scheduleData) {
        this.nextLessonsContainer.innerHTML = ''
        
        const { lessons, bells, lessonOverrides = [] } = scheduleData || {}

        if (!lessons || !lessons.length) {
            const empty = document.createElement('p')
            empty.className = 'emptyState'
            empty.textContent = 'Ближайших уроков нет.'
            this.nextLessonsContainer.appendChild(empty)
            return
        }

        lessons.forEach((lesson, i) => {
            const isModified = lessonOverrides[i] || false
            
            const card = window.scheduleCore.createLessonCard(
                lesson, 
                bells ? bells[i] : null, 
                isModified
            )
            this.nextLessonsContainer.appendChild(card)
        })
    }

    // mode: 'next'     — обычный режим, показываем оставшиеся уроки сегодня
    //       'today'    — уроки сегодня ещё не начались
    //       'tomorrow' — уроки на сегодня закончились (или сегодня выходной)
    setMode(mode, schedule = null, title = null) {
        if (this.mode === mode) return
        this.mode = mode

        if (mode === 'tomorrow') {
            this.headerEl.textContent = title || window.translator.translate('tomorrow')
            document.getElementById('collapseDoneLessons').style.display = 'none'
            this.renderList(schedule || window.scheduleCore.getTomorrow())
        } else if (mode === 'today') {
            this.headerEl.textContent = window.translator.translate('today')
            delete document.getElementById('collapseDoneLessons').style.display
            this.renderList(window.scheduleCore.today)
        } else {
            this.headerEl.textContent = window.translator.translate('next')
            delete document.getElementById('collapseDoneLessons').style.display
            this.renderList(window.scheduleCore.today)
        }
    }

    updateNextLessons() {
        if (this.mode === 'tomorrow') return // расписание на завтра прошедшими/текущими не подсвечиваем

        const bells = window.scheduleCore.today.bells
        const ct = window.timeMgr.currentTime.getTime()

        this.nextLessonsContainer.querySelectorAll('.lessonCardContainer').forEach((el, i) => {
            if (!bells || !bells[i]) return
            const lessonStartDate = window.timeMgr.stringToTime(bells[i][0])
            const lessonEndDate = window.timeMgr.stringToTime(bells[i][1])

            if (lessonStartDate < ct && lessonEndDate > ct) {
                el.classList.add('currentLesson')
                el.classList.remove('doneLesson')
            } else if (ct > lessonStartDate) {
                el.classList.remove('currentLesson')
                el.classList.add('doneLesson')
            } else {
                el.classList.remove('currentLesson')
                el.classList.remove('doneLesson')
            }
        })
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.scheduleNow = new scheduleNow()
    window.scheduleNow.setMode('next')
})