const mql = window.matchMedia("(orientation: landscape) and (min-width: 761px)");

const handleScreenChange = (e) => {
    if (e.matches) {
        console.log("Десктоп");
        window.isMobile = false;
    } else {
        console.log("Мобильный");
        window.isMobile = true;
    }
};

mql.addEventListener("change", handleScreenChange);


// Первая проверка
handleScreenChange(mql);
!isMobile ? document.getElementById('nav').classList.toggle('active') : null;