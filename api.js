
const API = (() => {
  const BASE_URL = 'https://script.google.com/macros/s/AKfycbwfYG3BW-HBGEC5aI2RJe2kIZH7FKDSrNMh2TIAd-hBf24pfeaPCkH3K_Uw3PZ4SujD4w/exec';
  const TOKEN = 'BochkaStryiska_2026_8Fk29mPqLx';

  async function get(params) {
    const url = new URL(BASE_URL);
    Object.entries({...params, token:TOKEN}).forEach(([k,v]) => url.searchParams.set(k,v));
    const response = await fetch(url.toString(), {cache:'no-store', redirect:'follow'});
    const data = await response.json();
    if (!data.ok) throw new Error(data.error || 'Помилка API');
    return data;
  }

  async function post(payload) {
    const body = new URLSearchParams();
    Object.entries({...payload, token:TOKEN}).forEach(([k,v]) => {
      body.set(k, typeof v === 'object' ? JSON.stringify(v) : v);
    });
    const response = await fetch(BASE_URL, {method:'POST', body, redirect:'follow'});
    const data = await response.json();
    if (!data.ok) throw new Error(data.error || 'Помилка API');
    return data;
  }

  return {
    ping:()=>get({action:'ping'}),
    config:()=>get({action:'config'}),
    readDay:(date)=>get({action:'day',date}),
    reconcile:(date)=>get({action:'reconcile',date}),
    logs:(limit=100)=>get({action:'logs',limit}),
    save:(date,kind,counts,user)=>post({
      action:'save',date,kind,counts,bartender:user.name,bartenderId:user.id
    }),
    addUser:(name,pin)=>post({action:'user_add',name,pin}),
    deleteUser:(id)=>post({action:'user_delete',id}),
    setAdminPin:(pin)=>post({action:'admin_pin',pin})
  };
})();
