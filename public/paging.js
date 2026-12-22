const positions=new Map();

export function changePage(key,number){
  const current=positions.get(key);
  if(current&&Number.isInteger(number))current.number=number;
}

export function paginate(key,items,query=[],size=10){
  const signature=JSON.stringify(query);
  const old=positions.get(key);
  const pages=Math.max(1,Math.ceil(items.length/size));
  const number=old?.signature===signature?Math.min(pages,Math.max(1,old.number)):1;
  positions.set(key,{signature,number});
  const offset=(number-1)*size;
  const rows=items.slice(offset,offset+size);
  if(pages===1)return {rows,offset,controls:''};
  const button=(n,title,label,disabled)=>`<button data-list="${key}" data-jump="${n}" aria-label="${title}" ${disabled?'disabled':''}>${label}</button>`;
  const controls=`<div role="group" aria-label="翻页" class="pager" data-pager="${key}">
    <div class="pager-bar">
      <span class="pager-total">共 ${items.length} 条</span>
      <span class="pager-sep" aria-hidden="true"></span>
      ${button(1,'第一页','«',number<=1)}${button(number-1,'上一页','‹',number<=1)}
      <strong class="pager-cur" aria-live="polite">${number} / ${pages}</strong>
      ${button(number+1,'下一页','›',number>=pages)}${button(pages,'最后一页','»',number>=pages)}
    </div>
  </div>`;
  return {rows,offset,controls};
}
