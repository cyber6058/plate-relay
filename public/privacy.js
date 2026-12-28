fetch('/api/status',{cache:'no-store'}).then(r=>r.json()).then(({contact})=>{
  if(contact) {
    const link=document.createElement('a')
    link.textContent=contact
    link.href='mailto:'+contact
    document.getElementById('contact').replaceChildren('For support and privacy requests, contact ',link,'.')
  }
}).catch(()=>{})
