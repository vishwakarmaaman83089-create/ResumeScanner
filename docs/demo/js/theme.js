// Runs before the page is drawn, so a dark page never flashes white
try { if (localStorage.getItem('srs-theme') === 'dark') document.documentElement.dataset.theme = 'dark'; } catch { /* storage is off */ }
