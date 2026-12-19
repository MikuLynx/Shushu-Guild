// Ad-blocker check, run when the registration page loads.
// Looks for three signs: a "banner-like" element being hidden, and two bait script files being blocked or replaced.
// Turn off with  window.ADBLOCK_CHECK = false;  in js/config.js
window.detectAdBlock = function () {
  if (window.ADBLOCK_CHECK === false) return Promise.resolve(false);

  const cosmetic = new Promise(resolve => {
    const d = document.createElement('div');
    d.className = 'ad ads adsbox ad-banner ad-placement adsbygoogle pub_300x250 text-ad textAd text_ad text_ads text-ads text-ad-links';
    d.style.cssText = 'position:absolute;left:-9999px;top:-9999px;width:10px;height:10px;';
    d.innerHTML = '&nbsp;';
    document.body.appendChild(d);
    setTimeout(() => {
      const cs = getComputedStyle(d);
      const hidden = !d.offsetHeight || !d.offsetWidth || cs.display === 'none' || cs.visibility === 'hidden';
      d.remove(); resolve(hidden);
    }, 150);
  });

  // Blocked if the file fails to load, or loads but did not run (some blockers swap in an empty stand-in).
  const bait = (src, flag) => new Promise(resolve => {
    delete window[flag];
    const s = document.createElement('script');
    s.src = src + '?_=' + Date.now();
    s.onload = () => { s.remove(); resolve(!window[flag]); };
    s.onerror = () => { s.remove(); resolve(true); };
    document.head.appendChild(s);
  });

  return Promise.all([cosmetic, bait('js/ads.js', '__bait_ads'), bait('js/prebid-ads.js', '__bait_prebid')])
    .then(r => r.some(Boolean));
};
