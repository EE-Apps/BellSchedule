// js/page/lessonInfoPage.js

class lessonInfoPage {
    constructor() {
        this.lesson = ''
        this.els = {
            container: document.getElementById('lessonInfoContainer'),
            teacherH: document.getElementById('lessonInfoTeacherH'),
            teacherText: document.getElementById('lessonInfoTeacherText'),
            teacherInput: document.getElementById('lessonInfoTeacherInput'),
            placeH: document.getElementById('lessonInfoPlaceH'),
            placeText: document.getElementById('lessonInfoPlaceText'),
            placeInput: document.getElementById('lessonInfoPlaceInput'),
            pageHeader: document.querySelector('#lessonInfo .page-header h1'),
            pageHeaderInput: document.getElementById('lessonInfoNameInput'),
            pageIdInput: document.getElementById('lessonInfoIdInput'),
            schedule: document.getElementById('lessonInfoSchedule'),
        }

        this.init()
    }

    init() {
        this.lesson = Object.keys(window.settings.schedule.lessons)[0] ?? ''
        this.renderLesson()
        this.eventListeners()
    }

    eventListeners() {
        this.els.teacherInput.addEventListener('change', () => {
            window.settingsManager.set(`schedule.lessons.${this.lesson}.teacher`, this.els.teacherInput.value)
            window.appScheduleChanged?.()
        })
        this.els.placeInput.addEventListener('change', () => {
            window.settingsManager.set(`schedule.lessons.${this.lesson}.place`, this.els.placeInput.value)
            window.appScheduleChanged?.()
        })
        this.els.pageHeaderInput.addEventListener('change', () => {
            window.settingsManager.set(`schedule.lessons.${this.lesson}.name`, this.els.pageHeaderInput.value)
            this.els.pageHeader.textContent = this.els.pageHeaderInput.value
            window.appScheduleChanged?.()
        })
        this.els.pageIdInput.addEventListener('change', () => {
            const oldKey = this.lesson
            const newKey = this.els.pageIdInput.value.trim()
            if (!newKey || newKey === oldKey || window.settings.schedule.lessons[newKey]) {
                this.els.pageIdInput.value = oldKey
                return
            }
            window.settingsManager.set(`schedule.lessons.${newKey}`, window.settingsManager.get(`schedule.lessons.${oldKey}`))
            window.settingsManager.del(`schedule.lessons.${oldKey}`)

            window.settings.schedule.daySchedules.forEach(day => {
                day.forEach((lessonKey, idx) => {
                    if (lessonKey === oldKey) day[idx] = newKey
                })
            })
            window.settingsManager.set('schedule.daySchedules', window.settings.schedule.daySchedules)

            this.lesson = newKey
            this.renderLesson()
            window.appScheduleChanged?.()
            window.changePage('lessonInfo', newKey)
        })
    }

    toggleEdit(mode) {
        if (mode == 'edit' && !this.els.container.classList.contains('edit')) this.els.container.classList.add('edit')
        else if (mode == 'view') this.els.container.classList.remove('edit')
        else this.els.container.classList.toggle('edit')
    }

    createLesson() {
        let number = 1
        let key = 'new-lesson'
        while (window.settings.schedule.lessons[key]) key = `new-lesson-${number++}`
        window.settings.schedule.lessons[key] = { name: 'Новый урок', teacher: '', place: '' }
        window.settingsManager.set('schedule.lessons', window.settings.schedule.lessons)
        this.lesson = key
        this.renderLesson()
        this.toggleEdit('edit')
        window.appScheduleChanged?.()
        window.changePage('lessonInfo', key)
    }

    async deleteLesson() {
        if (!this.lesson || !window.settings.schedule.lessons[this.lesson]) return
        const result = await window.modalMgr?.createModalConfirm('delete-lesson', 'Удалить урок?', `Урок «${window.settings.schedule.lessons[this.lesson].name}» и все его вхождения будут удалены.`, [
            { label: 'Отмена', value: 'cancel', className: 'sec' },
            { label: 'Удалить', value: 'delete', className: 'danger' }
        ])
        if (result?.cancelled || result?.value !== 'delete') return
        const removed = this.lesson
        delete window.settings.schedule.lessons[removed]
        window.settings.schedule.daySchedules.forEach(day => {
            for (let index = day.length - 1; index >= 0; index--) {
                if (day[index] === removed) day.splice(index, 1)
            }
        })
        window.settingsManager.set('schedule', window.settings.schedule)
        this.lesson = Object.keys(window.settings.schedule.lessons)[0] || ''
        window.appScheduleChanged?.()
        window.changePage('lessons')
    }

    renderLesson() {
        const lessonData = window.settings.schedule.lessons[this.lesson]

        if (!lessonData) {
            this.els.pageHeader.textContent = 'Урок'
            this.els.schedule.innerHTML = '<p>Неизвестный урок</p>'
            return
        }

        this.els.teacherH.textContent = translator.translate('teacher')
        this.els.placeH.textContent = translator.translate('place')

        this.els.pageHeader.textContent = lessonData.name
        this.els.teacherText.textContent = lessonData.teacher || ''
        this.els.placeText.textContent = lessonData.place || ''

        this.els.teacherInput.value = lessonData.teacher || ''
        this.els.placeInput.value = lessonData.place || ''
        this.els.pageHeaderInput.value = lessonData.name
        this.els.pageIdInput.value = this.lesson

        this.els.schedule.innerHTML = ''
        
        const today = new Date(window.timeMgr.currentTime)
        const defaultSchedules = window.settings.schedule.daySchedules
        
        for (let i = 0; i < 7; i++) {
            const checkDate = new Date(today)
            checkDate.setDate(today.getDate() + i)
            const dayIndex = (checkDate.getDay() + 6) % 7
            
            const daySchedule = window.scheduleCore.getDaySchedule(dayIndex, checkDate)
            
            if (daySchedule.isDayOff) continue
            
            const defaultLessons = defaultSchedules[dayIndex] || []
            const finalLessons = daySchedule.lessons
            const bells = daySchedule.bells
            
            const maxLessons = Math.max(defaultLessons.length, finalLessons.length)
            
            for (let lessonIdx = 0; lessonIdx < maxLessons; lessonIdx++) {
                const defaultL = defaultLessons[lessonIdx]
                const finalL = finalLessons[lessonIdx]
                
                const bell = bells[lessonIdx]
                const [timeStart, timeEnd] = bell || ['', '']
                
                const dateStr = checkDate.toLocaleDateString('ru-RU', { day: 'numeric', month: 'long' })
                const isToday = (i === 0)
                const dayName = translator.translate('day' + dayIndex)
                
                if (finalL == this.lesson) {
                    const isOverrideAdd = (defaultL != this.lesson)
                    const className = `lessonCard inLessonInfoPage ${isOverrideAdd ? 'override_add' : ''}`
                    
                    const el = document.createElement('div')
                    el.className = className
                    el.innerHTML = `
                        <div class="lessonLeft">
                            <b class="lessonName ${isToday ? 'today' : ''}">
                                ${dayName} ${isOverrideAdd ? '- ' + dateStr : ''}
                            </b>
                            <p class="lessonTime">${translator.translate('lesson')} ${lessonIdx + 1}</p>
                        </div>
                        <div class="lessonRight">
                            <p>${timeStart}</p>
                            <p>${timeEnd}</p>
                        </div>
                    `
                    this.els.schedule.appendChild(el)
                } 
                // Сценарий 2: Урок был в базовом расписании, но был отменён или заменён другим
                else if (defaultL == this.lesson && finalL != this.lesson) {
                    const statusText = (finalL === 'cancelled' || finalL === 'free') ? 'отменён' : 'заменён'
                    const className = `lessonCard inLessonInfoPage override_del`
                    
                    const el = document.createElement('div')
                    el.className = className
                    el.innerHTML = `
                        <div class="lessonLeft">
                            <b class="lessonName strike-through">
                                ${dayName} - ${dateStr} (${statusText})
                            </b>
                            <p class="lessonTime">${translator.translate('lesson')} ${lessonIdx + 1}</p>
                        </div>
                        <div class="lessonRight">
                            <p>${timeStart}</p>
                            <p>${timeEnd}</p>
                        </div>
                    `
                    this.els.schedule.appendChild(el)
                }
            }
        }
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.lessonInfoPage = new lessonInfoPage()
})
