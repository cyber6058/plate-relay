fetch('/api/status',{cache:'no-store'}).then(r=>r.json()).then(({contact})=>{
  if(contact) {
    const link=document.createElement('a')
    const project=contact.startsWith('https://github.com/')
    link.textContent=project?'project support':contact
    link.href=project?contact:'mailto:'+contact
    link.rel='noreferrer'
    document.getElementById('contact').replaceChildren('For support and privacy requests, use ',link,project?'. This is a public board. Ask for a private follow-up without including your email, routine, or other personal data.':'.')
  }
}).catch(()=>{})
