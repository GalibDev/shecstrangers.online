export const guide='guide/'
const site='https://shecstrangers.online/'

export function Seo({en,alternative}:{en:boolean;alternative:boolean}){
  const path=alternative?guide:''
  const url=site+(en?'en/':'')+path
  const title=(alternative
    ? en?'How to chat with strangers in Bangladesh':'বাংলাদেশে অপরিচিতদের সঙ্গে চ্যাট করার গাইড'
    : en?'Shyamoli Engineering College student chat':'শ্যামলী ইঞ্জিনিয়ারিং কলেজের শিক্ষার্থীদের জন্য বেনামি চ্যাট')+' | SHEC Strangers'
  const description=alternative
    ? en?'Learn how to start an anonymous campus chat in Bangla or English, find a match in Bangladesh and block or report someone on SHEC Strangers. Ages 18+.'
      :'SHEC Strangers-এ বাংলাদেশ বেছে নিয়ে কীভাবে বাংলা বা ইংরেজিতে পরিচয় গোপন রেখে চ্যাট করবেন, ম্যাচ খুঁজবেন ও প্রয়োজনে রিপোর্ট করবেন তা জানুন। বয়স ১৮+।'
    : en?'Chat anonymously in Bangla or English without signing up. An independent 18+ community for Shyamoli Engineering College students. Student status is unverified.'
      :'অ্যাকাউন্ট ছাড়াই বাংলা বা ইংরেজিতে পরিচয় গোপন রেখে চ্যাট করুন। শ্যামলী ইঞ্জিনিয়ারিং কলেজের শিক্ষার্থীদের স্বাধীন উদ্যোগ। শিক্ষার্থী পরিচয় যাচাই করা হয় না। বয়স ১৮+।'
  const image=site+'brand-assets/logo-full.png'
  const shareTitle=alternative?title:'SHEC Strangers — Same Campus. New Connections.'
  const shareDescription=alternative?description:en
    ?'Chat anonymously in Bangla or English. No sign-up needed. Ages 18+.'
    :'একই ক্যাম্পাস, নতুন পরিচয়! পরিচয় গোপন রেখে চ্যাট করুন। রেজিস্ট্রেশন লাগে না। বয়স ১৮+।'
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
    <meta property="og:title" content={shareTitle}/>
    <meta property="og:description" content={shareDescription}/>
    <meta property="og:url" content={url}/>
    <meta property="og:image" content={site+'brand-assets/share-square.png'}/>
    <meta property="og:image:type" content="image/png"/>
    <meta property="og:image:width" content="512"/>
    <meta property="og:image:height" content="512"/>
    <meta property="og:image:alt" content="SHEC Strangers"/>
    <meta property="og:locale" content={en?'en_BD':'bn_BD'}/>
    <meta property="og:locale:alternate" content={en?'bn_BD':'en_BD'}/>
    <script type="application/ld+json">{JSON.stringify(schema)}</script>
  </>
}
