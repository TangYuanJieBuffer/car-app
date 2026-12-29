/* 统一交互：热区点击不再弹黑色 toast 提示 */
let toastTimer;
function showToast(){/* 已按需求关闭所有点击提示 */}

/* banner 自动轮播：只在图片区水平滑动切换，界面框架静止不动
   要点：复位的图必须「无动画」瞬移到右侧待命，否则会从左滑回右扫过屏幕形成残影 */
(function(){
  var banners=document.querySelectorAll('.banner');
  if(!banners.length)return;
  var SPEED=1600;          // 切换间隔(ms)，快节奏
  var ANIM=700;            // 与 CSS transform 过渡时长一致
  function park(im){       // 关闭过渡 → 复位到右侧 101% → 强制回流 → 恢复过渡
    im.style.transition='none';
    im.classList.remove('on','out');
    void im.offsetWidth;
    im.style.transition='';
  }
  // 所有 banner 共用一个时钟，严格同步切换（同页多组轮播节奏一致）
  var items=[];
  banners.forEach(function(box){
    var imgs=[].slice.call(box.querySelectorAll('img'));
    if(imgs.length<2)return;
    var dots=document.getElementById(box.getAttribute('data-dots')||'');
    var dotsArr=dots?[].slice.call(dots.querySelectorAll('i')):null;
    items.push({imgs:imgs,dotsArr:dotsArr,idx:0});
  });
  if(!items.length)return;
  setInterval(function(){
    items.forEach(function(it){
      var imgs=it.imgs, idx=it.idx;
      var cur=imgs[idx];
      var nextIdx=(idx+1)%imgs.length;
      var next=imgs[nextIdx];
      park(next);                       // 下一张先无动画停在右侧起点
      cur.classList.remove('on');
      cur.classList.add('out');         // 当前张向左滑出
      next.classList.add('on');         // 下一张从右滑入
      if(it.dotsArr&&it.dotsArr.length===imgs.length){
        it.dotsArr.forEach(function(d,i){d.classList.toggle('on',i===nextIdx);});
      }
      // 动画结束后把滑出的图「无动画」送回右侧待命，避免残影回扫
      setTimeout(function(){
        if(!cur.classList.contains('out'))return;  // 已被后续轮次接管则跳过
        park(cur);
      },ANIM+60);
      it.idx=nextIdx;
    });
  },SPEED);
})();

/* ========== 个人资料编辑（头像/昵称/统计/VIN/续航）==========
   数据存 localStorage 'car718.profile'，跨页共享，刷新后保留。 */
(function(){
  var KEY='car718.profile';
  var DEFAULTS={
    avatar:'',name:'保时捷用户HK2ww8',post:0,fav:0,follow:0,fans:0,
    vin:'WP0A*********5648',range:421,
    fuel:50,mile:9839
  };
  function load(){
    var d={};for(var k in DEFAULTS)d[k]=DEFAULTS[k];
    try{var s=JSON.parse(localStorage.getItem(KEY)||'null');if(s)for(var k2 in d)if(s[k2]!==undefined)d[k2]=s[k2];}catch(e){}
    // 旧版占位默认昵称升级为新默认昵称
    if(d.name==='Roy')d.name=DEFAULTS.name;
    return d;
  }
  function save(d){try{localStorage.setItem(KEY,JSON.stringify(d));}catch(e){}}
  window.CAR718_PROFILE={load:load,save:save,DEFAULTS:DEFAULTS};

  // 把数据渲染到页面覆盖层（各页按存在的元素更新）
  function render(){
    var d=load();
    var set=function(sel,val){var el=document.querySelector(sel);if(el)el.textContent=val;};
    set('[data-pf="name"]',d.name);
    set('[data-pf="post"]',d.post);
    set('[data-pf="fav"]',d.fav);
    set('[data-pf="follow"]',d.follow);
    set('[data-pf="fans"]',d.fans);
    var vinEl=document.querySelector('[data-pf="vin"]');
    if(vinEl)vinEl.textContent='VIN: '+d.vin;
    var rg=document.querySelector('[data-pf="range"]');if(rg)rg.innerHTML=d.range+'<span class="pf-unit">km</span>';
    // 车辆页油量进度条：底图渐变条默认画满，按油量%用浅色轨道遮住右侧未填充部分
    var fr=document.querySelector('[data-fuel-rest]');
    if(fr){var fv=Number(d.fuel);if(!isFinite(fv))fv=0;fv=Math.max(0,Math.min(100,fv));fr.style.left=fv+'%';}
    // 小组件页：油位/续航/里程
    var setWg=function(sel,val,unit){var el=document.querySelector(sel);if(el)el.innerHTML=val+'<span class="wg-unit">'+unit+'</span>';};
    setWg('[data-wg="fuel"]',d.fuel,'%');
    setWg('[data-wg="range"]',d.range,'km');
    setWg('[data-wg="mile"]',d.mile,'km');
    // 同步到 Android 桌面小组件（App 内同源接口 /__w，由 MainActivity 落到 SharedPreferences）
    if(location.host==='app.local'||location.protocol==='app:'){
      try{fetch('/__w?fuel='+encodeURIComponent(d.fuel)+'&range='+encodeURIComponent(d.range)+'&mile='+encodeURIComponent(d.mile),{cache:'no-store'}).catch(function(){});}catch(e){}
    }
    var av=document.querySelector('[data-pf="avatar"]');
    if(av)av.style.backgroundImage=d.avatar?'url('+d.avatar+')':'';
  }

  var FIELDS=[
    {k:'name',label:'名称',type:'text'},
    {k:'post',label:'发布数',type:'number'},
    {k:'fav',label:'收藏数',type:'number'},
    {k:'follow',label:'关注数',type:'number'},
    {k:'fans',label:'粉丝数',type:'number'},
    {k:'vin',label:'车辆VIN',type:'text'},
    {k:'range',label:'续航公里数',type:'number'},
    {k:'fuel',label:'油量(%)',type:'number'},
    {k:'mile',label:'里程(km)',type:'number'}
  ];

  function openEditor(){
    var d=load();
    var ov=document.createElement('div');
    ov.className='pf-mask';
    var html='<div class="pf-box"><div class="pf-head">编辑资料<span class="pf-close">×</span></div>'
      +'<div class="pf-body">'
      +'<div class="pf-avatar-row"><span>头像</span>'
      +'<span class="pf-avatar" id="pfAv" style="background-image:url('+(d.avatar||'assets/avatar_default.png?v=202612151846')+')"></span>'
      +'<input type="file" id="pfFile" class="pf-file" accept="image/*" aria-label="更换头像"></div>';
    FIELDS.forEach(function(f){
      html+='<label class="pf-row"><span>'+f.label+'</span><input type="'+f.type+'" data-k="'+f.k+'" value="'+(d[f.k]!==undefined?d[f.k]:'')+'"></label>';
    });
    html+='</div><div class="pf-foot"><button class="pf-cancel">取消</button><button class="pf-save">保存</button></div></div>';
    ov.innerHTML=html;
    document.body.appendChild(ov);

    var file=ov.querySelector('#pfFile'), av=ov.querySelector('#pfAv');
    /* iOS WebClip：input 直接透明铺满整行作为真实点击目标（不能用 display:none + file.click()，
       WebKit 会忽略程序化点击导致相册/相机打不开）；选中后居中裁成 256×256 JPEG 再存，
       避免原图 dataURL 超过 localStorage 配额导致保存失败、头像改了没反应。 */
    function applyAvatar(dataUrl){if(!dataUrl)return;d.avatar=dataUrl;av.style.backgroundImage='url('+dataUrl+')';}
    function shrinkAvatar(f){
      var u=null;
      try{u=URL.createObjectURL(f);}catch(e){u=null;}
      var finished=false;
      function viaReader(){
        if(finished)return;finished=true;
        var r=new FileReader();
        r.onload=function(){applyAvatar(r.result);};
        r.onerror=function(){};
        r.readAsDataURL(f);
      }
      if(!u){viaReader();return;}
      var img=new Image();
      img.onload=function(){
        if(finished)return;
        var out='';
        try{
          var S=256, c=document.createElement('canvas');c.width=S;c.height=S;
          var ctx=c.getContext('2d');ctx.fillStyle='#fff';ctx.fillRect(0,0,S,S);
          var w=img.naturalWidth||img.width,h=img.naturalHeight||img.height;
          var side=Math.min(w,h),sx=(w-side)/2,sy=(h-side)/2;
          ctx.drawImage(img,sx,sy,side,side,0,0,S,S);
          out=c.toDataURL('image/jpeg',0.86);
        }catch(e){out='';}
        try{URL.revokeObjectURL(u);}catch(e){}
        if(out){finished=true;applyAvatar(out);}
        else viaReader();
      };
      img.onerror=function(){
        try{URL.revokeObjectURL(u);}catch(e){}
        viaReader();
      };
      img.src=u;
    }
    file.addEventListener('change',function(){
      var f=file.files&&file.files[0];if(!f)return;
      try{file.value='';}catch(e){}
      shrinkAvatar(f);
    });
    ov.querySelector('.pf-close').addEventListener('click',function(){ov.remove();});
    ov.querySelector('.pf-cancel').addEventListener('click',function(){ov.remove();});
    ov.addEventListener('click',function(e){if(e.target===ov)ov.remove();});
    ov.querySelector('.pf-save').addEventListener('click',function(){
      var inputs=ov.querySelectorAll('input[data-k]');
      inputs.forEach(function(inp){d[inp.getAttribute('data-k')]=inp.value;});
      ['post','fav','follow','fans','range','fuel','mile'].forEach(function(k){d[k]=d[k]===''?0:Number(d[k])||0;});
      save(d);render();ov.remove();
      try{if(localStorage.getItem(KEY)!==JSON.stringify(d))alert('头像图片过大，保存失败，请换一张较小的图片');}catch(e){}
      if(typeof showToast==='function')showToast('已保存');
    });
  }
  window.CAR718_EDIT_PROFILE=openEditor;
  document.addEventListener('click',function(e){
    var t=e.target.closest('[data-open-profile]');
    if(t){e.preventDefault();e.stopPropagation();openEditor();}
  });
  // 页面加载即渲染
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',render);else render();
  // 跨页同步（storage 事件）与从相册/后台返回时（iOS 可能从缓存恢复页面）刷新
  window.addEventListener('storage',render);
  window.addEventListener('pageshow',render);
  document.addEventListener('visibilitychange',function(){if(!document.hidden)render();});
  // ===== 车辆数据时间：点击显示当前点击的时间 =====
  function pad2(n){return n<10?'0'+n:''+n;}
  function fmtHM(d){return pad2(d.getHours())+':'+pad2(d.getMinutes());}
  function bindCarTime(){
    var el=document.querySelector('[data-car-time]');
    if(!el)return;
    var hm=el.querySelector('.ct-hm')||el;
    function setNow(){hm.textContent=fmtHM(new Date());}
    function flash(){
      setNow();
      el.classList.remove('ct-flash');
      void el.offsetWidth;
      el.classList.add('ct-flash');
    }
    setNow();
    el.addEventListener('click',function(e){e.preventDefault();e.stopPropagation();flash();});
    el.addEventListener('keydown',function(e){if(e.key==='Enter'||e.key===' '){e.preventDefault();flash();}});
    el.addEventListener('animationend',function(){el.classList.remove('ct-flash');});
    document.addEventListener('visibilitychange',function(){if(!document.hidden)setNow();});
  }
  if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',bindCarTime);else bindCarTime();
})();
