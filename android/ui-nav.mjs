// Use the same physical, visible navigation buttons as users. Old builds in
// the upgrade suite still have a persistent sidebar, even at phone widths.
export async function navigate(p,name) {
  const target=p.locator(`aside [data-nav="${name}"]`);
  await target.waitFor({state:'attached'});
  if(!await target.isVisible()) {
    const back=p.locator('header [data-xgc=back]');
    if(await back.isVisible())await back.click();
    await p.locator('header [data-xgc=menu]').click();
  }
  await target.click();
}
export async function touch(p,selector) {
  const name=/^aside \[data-nav="([^"]+)"\]$/.exec(selector)?.[1];
  if(name)return navigate(p,name);
  if(selector==='[data-act=assistant]' && await p.locator('[data-xgc=assistant]').isVisible())
    return p.locator('[data-xgc=assistant]').click();
  await p.locator(selector).first().click();
}
