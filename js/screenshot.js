window.makeScreenshot = async (elQuery, noWatermark, noPadding) => {
    const element = document.querySelector(elQuery);
    if (!element) {
        console.error(`Элемент "${elQuery}" не найден`);
        return;
    }

    // 1. Сохраняем исходные стили
    const originalPadding = element.style.padding;
    const originalBackground = element.style.background;

    const rootStyles = getComputedStyle(document.documentElement);
    const resolvedPadding = rootStyles.getPropertyValue('--ds').trim() || '16px';
    const resolvedBg = rootStyles.getPropertyValue('--c-gray-900').trim() || '#18181b';

    // 2. Временные изменения
    if (noPadding !== true) element.style.padding = resolvedPadding;
    element.style.background = resolvedBg;

    let watermark = null;
    if (noWatermark !== true) {
        watermark = document.createElement('p');
        watermark.id = 'screenshotWatermark';
        watermark.innerText = 'EE BellSchedule';
        watermark.style.textAlign = 'center';
        watermark.style.width = '100%';
        if (noPadding !== true) watermark.style.marginTop = resolvedPadding;
        watermark.style.fontSize = rootStyles.getPropertyValue('--text-size-head').trim() || '16px';
        watermark.style.color = rootStyles.getPropertyValue('--c-gray-100').trim() || '#ffffff';
        element.appendChild(watermark);
    }

    try {
        if (typeof window.html2canvas !== 'function') {
            window.print();
            return;
        }

        const canvas = await html2canvas(element, {
            scale: Math.min(window.devicePixelRatio || 1, 1.5),
            useCORS: true,
            backgroundColor: resolvedBg.includes('color(') ? '#18181b' : resolvedBg,
            onclone: (clonedDoc, clonedEl) => {
                const colorProps = [
                    'color',
                    'backgroundColor',
                    'borderColor',
                    'borderTopColor',
                    'borderRightColor',
                    'borderBottomColor',
                    'borderLeftColor',
                    'outlineColor'
                ];
                const nodes = [clonedEl, ...clonedEl.querySelectorAll('*')];

                for (const node of nodes) {
                    const cs = clonedDoc.defaultView?.getComputedStyle(node) || getComputedStyle(node);
                    for (const prop of colorProps) {
                        const val = cs[prop];
                        if (val && (val.includes('color(') || val.includes('color-mix('))) {
                            node.style[prop] = prop === 'color' ? '#ffffff' : 'transparent';
                        }
                    }
                }
            }
        });

        await shareOrDownload(canvas);
    } catch (err) {
        console.error('Ошибка создания скриншота:', err);
    } finally {
        // 3. Очистка выполняется ВСЕГДА (даже при ошибках)
        element.style.padding = originalPadding;
        element.style.background = originalBackground;
        if (watermark) {
            watermark.remove();
        }
    }
};

async function canvasToFile(canvas, fileName) {
    return new Promise((resolve, reject) => {
        canvas.toBlob((blob) => {
            if (!blob) {
                reject(new Error('Не удалось сформировать Blob из canvas'));
                return;
            }
            resolve(new File([blob], fileName, { type: 'image/png' }));
        }, 'image/png');
    });
}

async function shareOrDownload(canvas) {
    if (window.AndroidBridge?.shareImage) {
        const base64Data = canvas.toDataURL('image/png');
        window.AndroidBridge.shareImage(base64Data);
        return;
    }

    const file = await canvasToFile(canvas, 'screenshot.png');

    if (navigator.canShare?.({ files: [file] })) {
        try {
            await navigator.share({
                files: [file],
                title: 'Расписание',
                text: 'Сделано в EE BellSchedule'
            });
            return;
        } catch (error) {
            if (error.name === 'AbortError') return;
            console.error('Ошибка Web Share API, переход к скачиванию:', error);
        }
    }

    fallbackDownload(file);
}

function fallbackDownload(file) {
    const link = document.createElement('a');
    const objectUrl = URL.createObjectURL(file);
    link.href = objectUrl;
    link.download = file.name;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);

    setTimeout(() => URL.revokeObjectURL(objectUrl), 100);
}