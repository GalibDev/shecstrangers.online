export const guide='guide/'
const site='https://shecstrangers.online/'

export function Seo({en,alternative}:{en:boolean;alternative:boolean}){
  const path=alternative?guide:''
  const url=site+(en?'en/':'')+path
  const title=(alternative
    ? en?'Campus chat guide: matching, safety and reporting':'ক্যাম্পাস চ্যাট গাইড — ম্যাচিং, নিরাপত্তা ও রিপোর্ট'
    : en?'Anonymous chat for Shyamoli Engineering College students':'শ্যামলী ইঞ্জিনিয়ারিং কলেজের শিক্ষার্থীদের জন্য বেনামি চ্যাট')+' | SHEC Strangers'
  const description=alternative
    ? en?'See how interests and region affect matches on SHEC Strangers, how to keep personal details private and how to block or report someone. Ages 18+.'
      :'SHEC Strangers-এ আগ্রহ ও অঞ্চল অনুযায়ী কীভাবে ম্যাচ হয়, ব্যক্তিগত তথ্য কীভাবে গোপন রাখবেন এবং কখন ব্লক বা রিপোর্ট করবেন তা জানুন। বয়স ১৮+।'
    : en?'Chat anonymously in Bangla or English without signing up. An independent 18+ community for Shyamoli Engineering College students. Student status is unverified.'
      :'অ্যাকাউন্ট ছাড়াই বাংলা বা ইংরেজিতে পরিচয় গোপন রেখে চ্যাট করুন। শ্যামলী ইঞ্জিনিয়ারিং কলেজের শিক্ষার্থীদের স্বাধীন উদ্যোগ। শিক্ষার্থী পরিচয় যাচাই করা হয় না। বয়স ১৮+।'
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
