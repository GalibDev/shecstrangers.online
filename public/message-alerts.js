self.addEventListener('message',event=>{
  const tab=event.source
  if(event.data?.type!=='incoming'||tab?.type!=='window')return
  event.waitUntil(self.registration.showNotification('SHEC Strangers',{
    body:event.data.invitation
      ?(event.data.bn?'আগের চ্যাট সঙ্গী আবার কথা বলতে চান।':'Your last chat partner wants to talk again.')
      :(event.data.bn?'নতুন বার্তা এসেছে।':'You have a new message.'),
    icon:'/brand-assets/icon-192.png',tag:'message-'+tab.id,data:tab.id
  }))
})
self.addEventListener('notificationclick',event=>{
  event.notification.close()
  event.waitUntil(self.clients.get(event.notification.data).then(tab=>tab?.focus()))
})
