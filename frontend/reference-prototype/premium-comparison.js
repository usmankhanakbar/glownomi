(()=>{
 const rows=[
  ['Intelligent product search','Included','Unlimited'],
  ['Add products to wishlist','Included','Included'],
  ['Add existing products','Included','Included'],
  ['Check product ingredients','Included','Included'],
  ['Create My Glow Routine','Included','Included'],
  ['Face / beauty analysis','—','Included'],
  ['Social media video summaries','—','Included'],
  ['Reminder Lab features','—','Included'],
  ['Ingredient explanations','—','Included'],
  ['Personalized natural-remedy routine generation','—','Included'],
  ['Digital routine handbooks','—','Included']
 ];
 const dialog=document.createElement('dialog');dialog.className='premium-compare-dialog';dialog.setAttribute('aria-labelledby','premium-compare-title');dialog.innerHTML=`<div class="premium-compare-header"><div><div class="premium-compare-eyebrow">DISCOVER YOUR OPTIONS</div><h2 id="premium-compare-title">Find your kind of glow.</h2><p>Compare what’s included in Free and Premium.</p></div><button class="premium-compare-close" type="button" aria-label="Close comparison">×</button></div><div class="premium-compare-body"><div class="premium-compare-intro"><span>✦</span><p>Start with the essentials, then explore more ways to personalize your beauty journey.</p></div><table><thead><tr><th scope="col">Features</th><th scope="col">Free</th><th scope="col"><span>✦</span> Premium</th></tr></thead><tbody>${rows.map(([feature,free,premium])=>`<tr><th scope="row">${feature}</th><td>${free==='—'?'<span class="premium-no" aria-label="Not included">—</span>':free==='Unlimited'?'<span class="premium-unlimited">Unlimited</span>':'<span class="premium-check" aria-label="Included">✓</span>'}</td><td>${premium==='Unlimited'?'<span class="premium-unlimited">Unlimited</span>':'<span class="premium-check" aria-label="Included">✓</span>'}</td></tr>`).join('')}</tbody></table><p class="premium-compare-note">Feature comparison is a preview. Pricing, limits and availability are still being defined.</p></div><div class="premium-compare-footer"><button type="button" class="premium-checkout-launch" data-preview-checkout>Preview checkout ↗</button><a href="/?view=premium" data-premium-page>Explore Premium <span aria-hidden="true">↗</span></a><button type="button" class="premium-compare-dismiss">Maybe later</button></div>`;document.body.append(dialog);
 let opener=null;
 document.addEventListener('click',e=>{const link=e.target.closest('a[href="/?view=premium"]');if(!link||link.hasAttribute('data-premium-page'))return;e.preventDefault();opener=link;if(!dialog.open){dialog.showModal();dialog.querySelector('.premium-compare-close').focus()}});
 dialog.addEventListener('click',e=>{if(e.target===dialog||e.target.closest('.premium-compare-close, .premium-compare-dismiss'))dialog.close()});dialog.addEventListener('close',()=>{if(opener?.isConnected)opener.focus()});
})();
