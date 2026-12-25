/* Фоновый поиск самого короткого решения интеграла (чтобы экран часов не замирал) */
importScripts('cas.js?v=42');
onmessage = e => {
  let r = null;
  try { CAS.DBG.ms = e.data.ms; r = CAS.integChain(e.data.f); } catch (x) { r = null; }
  try { postMessage({ id: e.data.id, r }); } catch (x) { postMessage({ id: e.data.id, r: null }); }
};
