export const guide='guide/'
const site='https://shecstrangers.online/'

export function Seo({en,alternative}:{en:boolean;alternative:boolean}){
  const path=alternative?guide:''
  const url=site+(en?'en/':'')+path
  const title=(alternative
    ? en?'How campus chat works':'কীভাবে চ্যাট করবেন'
    : en?'Same Campus. New Connections.':'একই ক্যাম্পাস, অচেনা মানুষ।')+' | SHEC Strangers'
  const description=alternative
    ? en?'Learn about matching, privacy and reporting on SHEC Strangers. Ages 18+.':'ম্যাচিং, গোপনীয়তা ও রিপোর্ট করার নিয়ম জানুন। বয়স ১৮+।'
    : en?'Anonymous chat for Shyamoli Engineering College students. Independent community, ages 18+. Student status is unverified.'
      :'পরিচয় গোপন রেখে নিজের ক্যাম্পাসের নতুন মানুষের সঙ্গে কথা বলুন। শ্যামলী ইঞ্জিনিয়ারিং কলেজের শিক্ষার্থীদের জন্য স্বাধীন উদ্যোগ। বয়স ১৮+।'
  const image=site+'brand-assets/logo-full.png'
  const schema={'@context':'https://schema.org','@graph':[
    {'@type':'WebSite','@id':site+'#website',url:site,name:'SHEC Strangers',inLanguage:['bn','en']},
    {'@type':'WebPage',url,name:title,description,inLanguage:en?'en':'bn',isPartOf:{'@id':site+'#website'},image}
  ]}
  return <>
    <title>{title}</title>
    <meta name="description" content={description}/>
    <link rel="canonical" href={url}/>
    <link rel="alternate" hrefLang="bn" href={site+path}/>
    <link rel="alternate" hrefLang="en" href={site+'en/'+path}/>
    <link rel="alternate" hrefLang="x-default" href={site+path}/>
    <meta property="og:type" content="website"/>
    <meta property="og:site_name" content="SHEC Strangers"/>
    <meta property="og:title" content={title}/>
    <meta property="og:description" content={description}/>
    <meta property="og:url" content={url}/>
    <meta property="og:image" content={image}/>
    <meta property="og:image:alt" content="SHEC Strangers"/>
    <meta property="og:locale" content={en?'en_BD':'bn_BD'}/>
    <meta property="og:locale:alternate" content={en?'bn_BD':'en_BD'}/>
    <script type="application/ld+json">{JSON.stringify(schema)}</script>
  </>
}
