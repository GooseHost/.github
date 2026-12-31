/* Markdown 渲染：marked.js（完整 GFM + 原始 HTML）+ DOMPurify 清洗 XSS */
function md2html(md){
  if(window.marked && window.DOMPurify){
    marked.setOptions({ gfm:true, breaks:true });
    return DOMPurify.sanitize(marked.parse(md));
  }
  return fallbackMd(md);
}

/* 备用手写解析器（marked CDN 不可用时使用） */
function fallbackMd(md){
  const lines=md.split('\n');
  let out='',inCode=false,listType=null,i=0;
  const inline=s=>s
    .replace(/`([^`]+)`/g,'<code>$1</code>')
    .replace(/\[([^\]]+)\]\(([^)]+)\)/g,(m,t,u)=>`<a href="${u.startsWith('http')?esc(u):'#'}" target="_blank" rel="noopener">${t}</a>`)
    .replace(/\*\*([^*]+)\*\*/g,'<strong>$1</strong>');
  const closeList=()=>{ if(listType){out+=`</${listType}>`;listType=null;} };
  const cells=l=>l.replace(/^\s*\|/,'').replace(/\|\s*$/,'').split('|').map(c=>c.trim());
  while(i<lines.length){
    const line=lines[i].replace(/\r$/,'');
    if(/^```/.test(line)){ closeList(); out+=inCode?'</code></pre>':'<pre><code>'; inCode=!inCode; i++; continue; }
    if(inCode){ out+=esc(line)+'\n'; i++; continue; }
    if(/^\s*$/.test(line)){ closeList(); i++; continue; }
    let m;
    /* 表格：表头行 + 分隔行 */
    if(/\|/.test(line) && i+1<lines.length && /^\s*\|?[\s:\-|]+\|[\s:\-|]*$/.test(lines[i+1]) && /-/.test(lines[i+1])){
      closeList();
      const head=cells(line), aligns=cells(lines[i+1]);
      const alignAttr=a=>/^:-+:$/.test(a)?'center':/^-+:$/.test(a)?'right':'left';
      out+='<table><thead><tr>'+head.map((h,c)=>`<th align="${alignAttr(aligns[c]||'')}">${inline(h)}</th>`).join('')+'</tr></thead><tbody>';
      i+=2;
      while(i<lines.length && /\|/.test(lines[i]) && !/^\s*$/.test(lines[i])){
        out+='<tr>'+cells(lines[i]).map(c=>`<td>${inline(c)}</td>`).join('')+'</tr>';
        i++;
      }
      out+='</tbody></table>';
      continue;
    }
    if((m=line.match(/^(#{1,6})\s+(.*)$/))){ closeList(); const lv=m[1].length; out+=`<h${lv}>${inline(m[2])}</h${lv}>`; i++; continue; }
    if(/^>\s?/.test(line)){ closeList(); out+=`<blockquote>${inline(line.replace(/^>\s?/,''))}</blockquote>`; i++; continue; }
    if(/^---+$/.test(line)){ closeList(); out+='<hr>'; i++; continue; }
    if((m=line.match(/^\s*[-*]\s+(.*)$/))){ if(listType!=='ul'){closeList();out+='<ul>';listType='ul';} out+=`<li>${inline(m[1])}</li>`; i++; continue; }
    if((m=line.match(/^\s*\d+\.\s+(.*)$/))){ if(listType!=='ol'){closeList();out+='<ol>';listType='ol';} out+=`<li>${inline(m[1])}</li>`; i++; continue; }
    closeList(); out+=`<p>${inline(line)}</p>`; i++;
  }
  closeList(); if(inCode) out+='</code></pre>';
  return sanitizeHtml(out);
}

/* 只允许安全的 HTML 标签与属性，剔除脚本/事件/on* 与 javascript: 链接 */
function sanitizeHtml(html){
  const doc=new DOMParser().parseFromString('<div id="root">'+html+'</div>','text/html');
  const root=doc.getElementById('root');
  const allow=new Set(['A','B','STRONG','I','EM','U','S','DEL','BR','HR','P','DIV','SPAN','H1','H2','H3','H4','H5','H6','UL','OL','LI','BLOCKQUOTE','CODE','PRE','IMG','TABLE','THEAD','TBODY','TR','TH','TD','DETAILS','SUMMARY','SUB','SUP','KBD','CENTER','SMALL','ABBR','FIGURE','FIGCAPTION','MARK']);
  const drop=new Set(['SCRIPT','STYLE','IFRAME','OBJECT','EMBED','LINK','META','FORM','INPUT','BUTTON','TEXTAREA','SELECT','SVG','MATH','BASE','NOSCRIPT','TEMPLATE']);
  const attrs=new Set(['href','src','alt','title','width','height','align','colspan','rowspan','class','id']);
  (function walk(node){
    Array.prototype.slice.call(node.children).forEach(el=>{
      if(drop.has(el.tagName)){ el.remove(); return; }
      if(!allow.has(el.tagName)){ el.replaceWith.apply(el,Array.prototype.slice.call(el.childNodes)); return; }
      Array.prototype.slice.call(el.attributes).forEach(a=>{
        const n=a.name.toLowerCase(),v=a.value.trim();
        if(n.startsWith('on') || !attrs.has(n)){ el.removeAttribute(a.name); return; }
        if((n==='href'||n==='src') && /^(javascript|data|vbscript):/i.test(v)){ el.removeAttribute(a.name); return; }
        if(n==='src' && !/^(https?:)?\/\//i.test(v) && !/^\//.test(v)){ el.removeAttribute(a.name); return; }
      });
      if(el.tagName==='A'){ el.setAttribute('target','_blank'); el.setAttribute('rel','noopener noreferrer'); }
      walk(el);
    });
  })(root);
  return root.innerHTML;
}

