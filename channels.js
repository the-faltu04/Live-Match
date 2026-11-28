/*
  THE VISIONARY — channel configuration

  DAILY UPDATE:
  1. Replace only the streamUrl value with your current authorized HLS (.m3u8)
     or MP4 source.
  2. Save this file and redeploy the static site.

  Add another channel by copying the object below and changing id, name,
  description, category and streamUrl. Do not put a private signing key here.
  Any URL placed in a public website can be viewed by site visitors.
*/
window.VISIONARY_CHANNELS = [
  {
    id: "sony-liv-sports-3",
    name: "Sony LIV Sports 3",
    description: "Live cricket · Hindi feed",
    category: "SPORTS",
    streamUrl: "https://liveakdai.slivcdn.com/hls/live/2119921/cricodi_2711/HIN/master.m3u8?hdnea=exp=1795868624~acl=/*~id=fdadda49217e62ad96e832d0b99abebe-1794646289302~hmac=7148be1fd26e0a4efdb384b854457a125d22dbbc4a43e03c556c10920aa4ff66"
  }
];
