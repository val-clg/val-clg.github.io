// L'écusson qu'on peut toucher (tout .ecu-tour) : une image fixe tout de suite (fond CSS), puis la vraie 3D (js/ecusson3d.js)
// dès qu'il apparaît à l'écran. Si la 3D ne peut pas se charger, l'image reste.
(() => {
  document.querySelectorAll(".ecu-tour").forEach(box => {
    const io = new IntersectionObserver(es => {
      if (!es.some(e => e.isIntersecting)) return; io.disconnect();
      import("./ecusson3d.js").then(m => { box.ecu = m.monter(box); }).catch(() => {});
    });
    io.observe(box);
  });
})();
