class ScheduleEditor {
    constructor() {
        this.container = document.getElementById('scheduleEditorContent')
        if (!this.container) {
            console.error('ScheduleEditor: Контейнер #scheduleEditorContent не найден')
            return
        }
        
        this.selectedDay = 0
        this.currentActiveTab = 'bells'
        this.ensureSchedule()
        
        this.lastValidSchedule = this.safeClone(window.settings.schedule)
        this.render()
    }

    get schedule() {
        return window.settings.schedule
    }

    safeClone(obj) {
        return typeof structuredClone === 'function' ? structuredClone(obj) : JSON.parse(JSON.stringify(obj))
    }

    ensureSchedule() {
        const schedule = this.schedule
        if (!schedule) return

        schedule.bellSchemas ||= {}
        schedule.daySchemas ||= Array(7).fill('')
        schedule.daySchedules ||= Array.from({ length: 7 }, () => [])

        while (schedule.daySchemas.length < 7) schedule.daySchemas.push('')
        while (schedule.daySchedules.length < 7) schedule.daySchedules.push([])

        if (!Object.keys(schedule.bellSchemas).length) {
            schedule.bellSchemas['Основной'] = [['08:30', '09:10']]
        }

        const firstSchema = Object.keys(schedule.bellSchemas)[0]
        schedule.daySchemas = schedule.daySchemas.map(name => 
            schedule.bellSchemas[name] ? name : firstSchema
        )
    }

    save() {
        const errors = window.ScheduleValidator?.validate(this.schedule) || []
        if (errors.length) {
            window.ScheduleValidator.notify(errors)
            window.settings.schedule = this.safeClone(this.lastValidSchedule)
            this.render()
            return false
        }
        
        this.lastValidSchedule = this.safeClone(this.schedule)
        window.settingsManager.set('schedule', this.schedule)
        window.appScheduleChanged?.()
        return true
    }

    async confirm(id, title, message) {
        const result = await window.modalMgr?.createModalConfirm(id, title, message, [
            { label: 'Отмена', value: 'cancel', className: 'sec' },
            { label: 'Удалить', value: 'delete', className: 'danger' }
        ])
        return result?.value === 'delete' && !result.cancelled
    }

    option(value, label, selected) {
        const option = document.createElement('option')
        option.value = value
        option.textContent = label
        if (selected) option.selected = true
        return option
    }

    button(text, className = 'aBtn sec', isHtml = false) {
        const button = document.createElement('button')
        button.type = 'button'
        button.className = className
        if (isHtml) {
            button.innerHTML = text
        } else {
            button.textContent = text
        }
        return button
    }

   
    activateTab(tabId) {
        this.currentActiveTab = tabId

       
        document.querySelectorAll('#scheduleEdit .btnsList button').forEach(btn => {
            if (btn.dataset.where === tabId) {
                btn.classList.add('active')
                btn.classList.remove('sec')
            } else {
                btn.classList.remove('active')
                btn.classList.add('sec')
            }
        })

       
        this.container.querySelectorAll('.scheduleEditorCard').forEach(card => {
            if (card.dataset.section === tabId) {
                card.classList.add('active')
                card.style.display = ''
            } else {
                card.classList.remove('active')
                card.style.display = 'none'
            }
        })
    }

    render() {
        this.ensureSchedule()
        this.container.innerHTML = ''

       
        const bellsCard = this.renderBellSchemas()
        bellsCard.dataset.section = 'bells'

        const lessonsCard = this.renderDaySchedule()
        lessonsCard.dataset.section = 'lessons'

        const sourcesCard = this.renderSourcesSection()
        sourcesCard.dataset.section = 'sources'

        this.container.append(bellsCard, lessonsCard, sourcesCard)

       
        this.activateTab(this.currentActiveTab)

        document.querySelectorAll('#scheduleEdit .btnsList button').forEach(btn => {
            btn.addEventListener('click', () => {
                this.activateTab(btn.dataset.where)
            })
        })
    }

    renderBellSchemas() {
        const card = document.createElement('section')
        card.className = 'scheduleEditorCard'
        card.innerHTML = `<h2>${window.translator.translate('bells_schedule')}</h2><p class="scheduleEditorHint">Шаблон можно назначить любому дню. Время сохраняется сразу после изменения.</p>`

       
        const safeDay = Math.max(0, Math.min(6, this.selectedDay))
        let currentSchema = this.schedule.daySchemas[safeDay]
        
        if (!this.schedule.bellSchemas[currentSchema]) {
            currentSchema = Object.keys(this.schedule.bellSchemas)[0] || 'Основной'
            this.schedule.daySchemas[safeDay] = currentSchema
        }

        const toolbar = document.createElement('div')
        toolbar.className = 'scheduleEditorToolbar'
        
        const schemaSelect = document.createElement('select')
        Object.keys(this.schedule.bellSchemas).forEach(name => {
            schemaSelect.appendChild(this.option(name, name, name === currentSchema))
        })
        
       
        schemaSelect.value = currentSchema
        
        schemaSelect.addEventListener('change', () => {
            this.schedule.daySchemas[safeDay] = schemaSelect.value
            this.save()
            this.render()
        })
        
        const label = document.createElement('label')
        label.textContent = 'Шаблон: '
        label.appendChild(schemaSelect)
        toolbar.appendChild(label)

        const nameInput = document.createElement('input')
        nameInput.type = 'text'
        nameInput.value = currentSchema
        nameInput.setAttribute('aria-label', 'Название шаблона звонков')
        nameInput.addEventListener('change', () => {
            const oldName = this.schedule.daySchemas[safeDay]
            const newName = nameInput.value.trim()
            
            if (!newName || newName === oldName || this.schedule.bellSchemas[newName]) {
                nameInput.value = oldName
                return
            }
            
            this.schedule.bellSchemas[newName] = this.schedule.bellSchemas[oldName]
            delete this.schedule.bellSchemas[oldName]
            this.schedule.daySchemas = this.schedule.daySchemas.map(name => name === oldName ? newName : name)
            this.save()
            this.render()
        })
        toolbar.appendChild(nameInput)

        const addSchema = this.button('Новый шаблон')
        addSchema.addEventListener('click', () => {
            let number = 1
            let name = 'Новый шаблон'
            while (this.schedule.bellSchemas[name]) name = `Новый шаблон ${number++}`
            
            this.schedule.bellSchemas[name] = [['08:30', '09:10']]
            this.save()
            this.render()
        })
        toolbar.appendChild(addSchema)

        const deleteSchema = this.button('Удалить шаблон', 'aBtn danger')
        deleteSchema.disabled = Object.keys(this.schedule.bellSchemas).length < 2
        deleteSchema.addEventListener('click', async () => {
            const current = this.schedule.daySchemas[safeDay]
            const replacement = Object.keys(this.schedule.bellSchemas).find(name => name !== current)
            if (!replacement) return
            
            if (!await this.confirm('delete-bell-schema', 'Удалить шаблон звонков?', `Шаблон «${current}» будет заменён на «${replacement}».`)) return
            
            delete this.schedule.bellSchemas[current]
            this.schedule.daySchemas = this.schedule.daySchemas.map(name => name === current ? replacement : name)
            this.save()
            this.render()
        })
        toolbar.appendChild(deleteSchema)
        card.appendChild(toolbar)

        const bells = this.schedule.bellSchemas[currentSchema]
        const rows = document.createElement('div')
        rows.className = 'scheduleEditorRows'
        
        bells.forEach((bell, index) => {
            const row = document.createElement('div')
            row.className = 'scheduleEditorRow'
            
            const number = document.createElement('span')
            number.textContent = `${index + 1}.`
            
            const start = document.createElement('input')
            start.type = 'time'
            start.value = bell[0]
            
            const end = document.createElement('input')
            end.type = 'time'
            end.value = bell[1]
            
           
            const update = () => {
                if (!start.value || !end.value || start.value >= end.value) {
                    row.classList.add('error')
                    row.title = 'Время окончания должно быть позже времени начала'
                    return
                }
                row.classList.remove('error')
                row.title = ''
                this.schedule.bellSchemas[currentSchema][index] = [start.value, end.value]
                this.save()
            }
            
            start.addEventListener('change', update)
            end.addEventListener('change', update)
            
            const remove = this.button('Удалить', 'aBtn danger')
            remove.addEventListener('click', async () => {
                if (bells.length === 1) return
                if (!await this.confirm('delete-bell', 'Удалить звонок?', 'Этот звонок будет удалён из шаблона.')) return
                
                this.schedule.bellSchemas[currentSchema].splice(index, 1)
                this.save()
                this.render()
            })
            
            row.append(number, start, document.createTextNode(' — '), end, remove)
            rows.appendChild(row)
        })
        card.appendChild(rows)

        const addBell = this.button(window.translator.translate('add_bell'))
        addBell.addEventListener('click', () => {
            const currentBells = this.schedule.bellSchemas[currentSchema]
            const previousEnd = currentBells.at(-1)?.[1] || '08:00'
            const [hours, minutes] = previousEnd.split(':').map(Number)
            
            const startMinutes = hours * 60 + minutes + 10
            const endMinutes = startMinutes + 40
            
            const formatTime = total => {
                const h = Math.floor((total % 1440) / 60)
                const m = total % 60
                return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
            }
            
            currentBells.push([formatTime(startMinutes), formatTime(endMinutes)])
            this.save()
            this.render()
        })
        card.appendChild(addBell)
        
        return card
    }

    renderDaySchedule() {
        const card = document.createElement('section')
        card.className = 'scheduleEditorCard'
        card.innerHTML = `<h2>${window.translator.translate('lessons_schedule')}</h2>`
        
        const tabs = document.createElement('div')
        tabs.className = 'scheduleEditorDayTabs'
        
        for (let day = 0; day < 7; day++) {
            const tab = this.button(window.translator?.translate(`dayCode${day}`) || `День ${day + 1}`, 'aBtn sec')
            tab.classList.toggle('active', day === this.selectedDay)
            tab.addEventListener('click', () => { 
                this.selectedDay = day 
                this.render() 
            })
            tabs.appendChild(tab)
        }
        card.appendChild(tabs)

       
        const safeDay = Math.max(0, Math.min(6, this.selectedDay))
        const lessons = this.schedule.daySchedules[safeDay] || []
        const currentSchema = this.schedule.daySchemas[safeDay]
        const bells = this.schedule.bellSchemas[currentSchema] || []
        const bellCount = bells.length

        const rows = document.createElement('div')
        rows.className = 'scheduleEditorRows'
        
        lessons.forEach((lessonKey, index) => {
            const row = document.createElement('div')
            row.className = 'scheduleEditorRow'
            
            const number = document.createElement('span')
            number.textContent = `${index + 1}.`
            
            const select = document.createElement('button')
            select.type = 'button'
            select.className = 'aBtn sec'
            select.textContent = this.schedule.lessons[lessonKey]?.name || lessonKey
            
            select.addEventListener('click', async () => {
                const result = await window.modalMgr?.createModalInput('select-lesson', 'Выберите урок', 'radio', '', {
                    value: lessonKey,
                    required: true,
                    radioOptions: Object.entries(this.schedule.lessons).map(([key, lesson]) => ({ 
                        value: key, 
                        label: lesson.name || key 
                    }))
                })
                
                if (!result?.cancelled && result.value) {
                    lessons[index] = result.value
                    this.save()
                    this.render()
                }
            })
            
            const remove = this.button('<img src="img/ui/cross.svg" alt="Удалить">', 'aBtn danger', true)
            remove.addEventListener('click', async () => {
                if (!await this.confirm('delete-scheduled-lesson', 'Удалить урок?', 'Урок будет убран из этого дня.')) return
                lessons.splice(index, 1)
                this.save()
                this.render()
            })
            
            row.append(number, select, remove)
            rows.appendChild(row)
        })
        card.appendChild(rows)

        const hint = document.createElement('p')
        hint.className = 'scheduleEditorHint'
        hint.textContent = lessons.length > bellCount 
            ? 'Уроков больше, чем звонков: лишние уроки не попадут в таймер.' 
            : `Уроков: ${lessons.length} звонков в шаблоне: ${bellCount}.`
        card.appendChild(hint)

        const addLesson = this.button('Добавить урок в день')
        addLesson.disabled = lessons.length >= bellCount
        addLesson.addEventListener('click', () => this.addLessonToSelectedDay())
        card.appendChild(addLesson)
        
        this.addDataActions(card)
        return card
    }

    renderSourcesSection() {
        const card = document.createElement('section')
        card.className = 'scheduleEditorCard sources'
        card.innerHTML = `<h2>${window.translator.translate('sources')}</h2>`
        
        const exportButton = this.button('Экспорт JSON')
        exportButton.addEventListener('click', () => this.downloadSchedule('bellschedule.json'))
        
        const backupButton = this.button('Резервная копия')
        backupButton.addEventListener('click', () => this.downloadSchedule())
        
        const importButton = this.button('Импорт JSON')
        const input = document.createElement('input')
        input.type = 'file'
        input.accept = 'application/json,.json'
        input.hidden = true
        
        input.addEventListener('change', () => {
            if (input.files[0]) {
                this.importSchedule(input.files[0])
                input.value = ''
            }
        })
        
        importButton.addEventListener('click', () => {
            if (this.isAndroid() && typeof window.AndroidBridge?.pickFile === 'function') {
                this.importSchedule()
            } else {
                input.click()
            }
        })
        
        card.append(exportButton, importButton, backupButton, input)
        return card
    }

    addLessonToSelectedDay() {
        const keys = Object.keys(this.schedule.lessons)
        if (!keys.length) {
            window.lessonInfoPage?.createLesson()
            return
        }
        
        const safeDay = Math.max(0, Math.min(6, this.selectedDay))
        const currentSchema = this.schedule.daySchemas[safeDay]
        const bells = this.schedule.bellSchemas[currentSchema] || []
        
        if (this.schedule.daySchedules[safeDay].length >= bells.length) return
        
        window.modalMgr?.createModalInput('add-lesson-to-day', 'Выберите урок', 'radio', '', {
            value: keys[0], 
            required: true,
            radioOptions: keys.map(key => ({ value: key, label: this.schedule.lessons[key].name || key }))
        }).then(result => {
            if (result?.cancelled || !result.value) return
            this.schedule.daySchedules[safeDay].push(result.value)
            this.save()
            this.render()
            window.changePage?.('scheduleEdit') 
        })
    }

    getScheduleJson() {
        return JSON.stringify({ version: 1, schedule: this.schedule }, null, 2)
    }

    isAndroid() {
        return window.bridge?.env === 'android' || typeof window.AndroidBridge !== 'undefined'
    }

    async downloadSchedule(fileName = 'bellschedule-backup.json') {
        const formattedJson = this.getScheduleJson()

        if (navigator.share) {
            const blob = new Blob([formattedJson], { type: 'application/json' })
            const file = new File([blob], fileName, { type: 'application/json' })
            const shareData = {
                title: 'Bell Schedule file',
                text: 'Расписание для приложения BellSchedule',
                files: [file],
            }

            const canShareFiles = typeof navigator.canShare === 'function' ? navigator.canShare(shareData) : true

            if (canShareFiles) {
                try {
                    await navigator.share(shareData)
                    return
                } catch (err) {
                    if (err?.name === 'AbortError') return
                }
            }
        }

        if (this.isAndroid() && window.bridge?.writeFile) {
            const saved = await window.bridge.writeFile(fileName, formattedJson)
            if (saved !== false) {
                window.notification?.success('Резервная копия сохранена', `Файл: ${fileName}`)
                return
            }
            window.notification?.error('Не удалось сохранить резервную копию', 'Нативное хранилище недоступно.')
            return
        }

        const blob = new Blob([formattedJson], { type: 'application/json' })
        const link = document.createElement('a')
        link.href = URL.createObjectURL(blob)
        link.download = fileName
        document.body.appendChild(link)
        link.click()
        link.remove()
        setTimeout(() => URL.revokeObjectURL(link.href), 100)
    }

    async readAndroidSchedule() {
        if (!window.bridge?.readFile) return null

        if (typeof window.AndroidBridge?.pickFile === 'function' && window.bridge.callAndroidNative) {
            const picked = await window.bridge.callAndroidNative('pickFile')
            if (picked) {
                return typeof picked === 'string' ? picked : picked.content
            }
        }

        const exported = await window.bridge.readFile('bellschedule-export.json')
        if (exported) return exported
        return window.bridge.readFile('bellschedule.json')
    }

    parseImportedSchedule(content) {
        try {
            const parsed = typeof content === 'string' ? JSON.parse(content) : content
            const imported = parsed.schedule || parsed
            const errors = window.ScheduleValidator?.validate(imported) || []
            
            if (errors.length) throw new Error(errors[0])
            
            window.settingsManager.set('schedule', imported)
            this.lastValidSchedule = this.safeClone(imported)
            window.appScheduleChanged?.()
            this.render()
            window.notification?.success('Расписание импортировано')
        } catch (error) {
            window.notification?.error('Не удалось импортировать расписание', error.message)
        }
    }

    async importSchedule(file) {
        if (file) {
            const reader = new FileReader()
            reader.onload = () => this.parseImportedSchedule(reader.result)
            reader.readAsText(file)
            return
        }

        if (this.isAndroid()) {
            try {
                const content = await this.readAndroidSchedule()
                if (!content) throw new Error('Файл не найден. Сначала сохраните резервную копию в приложение.')
                this.parseImportedSchedule(content)
            } catch (error) {
                window.notification?.error('Не удалось импортировать расписание', error.message)
            }
            return
        }
        
        window.notification?.error('Ошибка импорта', 'Файл не выбран или платформа не поддерживается.')
    }

    addDataActions(card) {
        const actions = document.createElement('div')
        actions.className = 'scheduleEditorToolbar'
        card.appendChild(actions)
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.scheduleEditor = new ScheduleEditor()
})