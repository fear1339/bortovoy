// Transparent, orthographic parts for the photo editor. Draw once per style and
// finish, then use the same texture for preview, corner fitting and export.
(() => {
  'use strict';
  const turn = Math.PI * 2;
  const heights = { rim:1000, front:220, rear:220, side:72, spoiler:110 };

  function draw(ctx, kind, style, finish, width, height, layer={}) {
    if (!Object.prototype.hasOwnProperty.call(heights,kind) || !(width>0 && height>0)) return;
    const rs = style===1, carbon=finish===1, silver=finish===2;
    const h = kind==='spoiler' && rs ? 200 : heights[kind];
    const c=ctx;
    const ramp=(gradient,stops)=>{
      stops.forEach((v,i)=>Array.isArray(v)
        ? gradient.addColorStop(v[0],v[1]) : gradient.addColorStop(i/(stops.length-1),v));
      return gradient;
    };
    const linear=(x,y,x2,y2,...stops)=>ramp(c.createLinearGradient(x,y,x2,y2),stops);
    const vertical=(y,y2,...stops)=>linear(0,y,0,y2,...stops);
    const radial=(r,...stops)=>ramp(c.createRadialGradient(0,0,0,0,0,r),stops);
    const shape=(path,fill,stroke,line=1)=>{
      const p=typeof path==='string'?new Path2D(path):path;
      if(fill){c.fillStyle=fill;c.fill(p)}
      if(stroke){c.lineWidth=line;c.strokeStyle=stroke;c.stroke(p)}
    };
    const edge=(d,color,size)=>shape(d,null,color,size);
    const circle=(r,fill,stroke,line,x=0,y=0)=>{
      const p=new Path2D();p.arc(x,y,r,0,turn);shape(p,fill,stroke,line)
    };
    const repeat=(n,fn,offset=0)=>{
      c.save();c.rotate(offset);
      for(let i=0;i<n;i++){fn(i);c.rotate(turn/n)}
      c.restore()
    };
    function mirror(fn) {
      fn();
      c.save();c.translate(1000,0);c.scale(-1,1);fn();c.restore()
    }
    function clipped(path,fn) {
      c.save();c.clip(new Path2D(path));fn();c.restore()
    }

    function wheel() {
      c.translate(500,500);
      const palette=[
        ['#373c40','#636a70','#b1b8bb','#e1e4e6','#f9fcff'],
        ['#0e1114','#262a30','#454b51','#737e87','#adb7bf'],
        ['#27180f','#614024','#a47241','#d9a362','#ffe1a0']
      ][finish] || ['#373c40','#636a70','#b1b8bb','#e1e4e6','#f9fcff'];
      const [dark,base,metal,light,hi]=palette;
      const polish=linear(-310,-415,185,470,light,hi,metal,[.46,base],[.53,dark],metal,hi,base);
      circle(500,'#0b0c0c');
      circle(494,polish);
      circle(486,radial(486,'#020304',[.82,'#08090a'],[.93,dark],[.98,base],metal),dark,5);
      circle(455,null,'#0009',7);
      circle(424,null,'#7f848733',3);
      // Drilled rotor sits behind the calliper and spokes.
      circle(365,linear(-280,-320,300,215,'#292929','#605f5a','#a09e96','#413f3a','#78756f','#262627'),'#151616',11);
      for(let i=232;i<360;i+=4)circle(i,null,i%3?'#1a191825':'#ffffed1f',1.8);
      repeat(28,()=>{
        for(let i=0;i<4;i++)circle(6.7,'#181818','#dfdcc677',1.6,8*i*i-24,250+30*i);
        edge('M-16 237 Q42 281 90 340','#282720aa',3)
      });
      circle(216,vertical(-220,220,'#0b0c0d','#494746','#202020'),'#111',7);
      repeat(12,()=>circle(12,'#161616','#625d57',2,0,193));
      c.save();c.rotate(-.16);
      shape('M286 -139 L298 -178 Q355 -189 383 -158 Q423 -19 384 148 Q370 180 312 169 L283 122 L278 48 L291 25 L291 -22 L275 -52Z',
        linear(286,-180,415,-174,'#4c0706','#b2160e','#ff4834','#b30f08','#540404'),'#130b09',10);
      shape('M312 -156 L369 -152 L390 -49 L385 75 L367 144 L315 147 L338 44 L337 -50Z',
        vertical(-160,160,'#890d06','#da2218','#92100b','#5b0501'));
      edge('M351 -88 L355 81 M362 -88 L366 81','#eededaa0',4);
      c.restore();
      circle(466,radial(465,'#000b',[.64,'#0001'],[.79,'#0004'],[.96,'#0008'],'#0002'));
      const spokeCount=style===0?5:style===1?14:9;
      // Each spoke has a recessed side, machined face and thin bevel. A common
      // reflection across the wheel keeps opposite spokes under the same light.
      const forms=[
        ['M-65 -74 L-78 -235 Q-95 -338 -151 -446 L-90 -464 Q-48 -380 0 -305 Q48 -380 90 -464 L151 -446 Q95 -338 78 -235 L65 -74Z',
         'M-48 -106 L-65 -249 L-128 -450 L-103 -457 Q-45 -327 -16 -295 L-18 -133Z',
         'M-50 -111 L-68 -249 L-131 -449'],
        ['M-35 -86 Q-46 -235 -208 -421 L-82 -462 Q32 -248 24 -89Z',
         'M-17 -98 Q-25 -254 -186 -428 L-109 -451 Q-11 -282 11 -110Z',
         'M-16 -104 Q-26 -252 -190 -427'],
        ['M-28 -96 Q-42 -193 -108 -276 L-54 -466 L-14 -470 L-54 -292 L0 -211 L54 -292 L14 -470 L54 -466 L108 -276 Q42 -193 28 -96Z',
         'M-15 -114 Q-26 -191 -92 -278 L-43 -469 L-26 -469 L-70 -289 L-6 -193 L-6 -124Z',
         'M-15 -114 Q-26 -191 -92 -278 L-43 -469']
      ][style] || [];
      if(!forms.length)return;
      const [profile,face,bevel]=forms;
      repeat(spokeCount,()=>{
        c.save();c.translate(6,14);shape(profile,'#030404ad','#03040488',14);c.restore();
      });
      repeat(spokeCount,i=>{
        const angle=i*turn/spokeCount;
        const axis=angle-.38;
        const dx=450*Math.sin(axis),dy=450*Math.cos(axis);
        const streak=linear(-dx,-dy,dx,dy,hi,light,metal,[.52,base],[.57,dark],metal,light);
        shape(profile,linear(-88,-150,82,-157,dark,base,dark,base,'#121315'),dark,3);
        shape(face,streak);
        edge(bevel,light,3);
        if(style!==1){
          c.save();c.scale(-1,1);
          shape(face,streak);edge(bevel,metal,3);c.restore()
        }
      });
      circle(470,null,polish,19);
      circle(480,null,hi,2);
      circle(456,null,dark,4);
      circle(142,radial(142,dark,[.65,base],dark,[.93,metal],'#0000'));
      repeat(5,()=>{
        circle(27,base,dark,2,0,99);
        circle(24,'#0a0b0b',null,0,0,102);
        c.save();c.translate(0,99);
        shape('M-19 0 L-9 -16.5 L9 -16.5 L19 0 L9 16.5 L-9 16.5Z',
          vertical(-16,16,'#a8abad','#55595c','#232528','#797d7e'));
        circle(12,vertical(-16,16,'#4a4b4b','#252629','#5c5c5d'),'#a3a3a355',2);
        c.restore()
      },Math.PI/5);
      circle(66,dark,'#0007',4);
      circle(59,vertical(-60,60,light,base,dark,light));
      circle(50,vertical(-50,55,'#474e53','#141619','#060708','#383d3f'),'#15171a',2);
      circle(20,null,metal,3);
      circle(496,linear(0,-500,-45,510,'#000b',[.16,'#0001'],[.48,'#0000'],[.72,'#fff1'],'#06060738'));
    }

    const skin=(top,bottom)=>silver
      ?vertical(top,bottom,'#70797f','#dce1e3','#a7b0b4','#838b90','#52585b','#34393c')
      :vertical(top,bottom,'#16191b','#485056','#232628','#0c0d0f','#181a1b','#08090a');
    const gloss=(top,bottom)=>vertical(top,bottom,'#0b0c0d','#393f44','#151719','#030405','#171b1e');
    const accent=(top,bottom)=>carbon?vertical(top,bottom,'#76110f','#ff5947','#de2118','#8e0a07')
      :vertical(top,bottom,'#121518',silver?'#f8f9fa':'#63696b','#363a3c','#080909');
    const rimLight=silver?'#f3f5f7ad':'#c8d0d466';
    // Dark carbon twill is clipped to the selected panel, leaving openings clear.
    function panel(d,top,bottom) {
      shape(d,skin(top,bottom),'#050608cb',1.8);
      if(carbon)clipped(d,()=>{
        const twill=new Path2D();
        for(let x=-h;x<1000+h;x+=6){twill.moveTo(x,top);twill.lineTo(x+bottom-top,bottom)}
        c.setLineDash([6,3]);shape(twill,null,'#c7c8c914',2.4);c.setLineDash([])
      })
    }
    function grille(d,coarse) {
      shape(d,'#060708');
      clipped(d,()=>{
        const cells=new Path2D(),size=coarse?9:6.5;
        const dy=Math.sqrt(3)*size;
        for(let x=0,i=0;x<1020;x+=size*1.5,i++){
          for(let y=(i%2)*dy;y<185;y+=2*dy){
            cells.moveTo(x-size,y);cells.lineTo(x-size/2,y-dy*.5);
            cells.lineTo(x+size/2,y-dy*.5);cells.lineTo(x+size,y);
            cells.lineTo(x+size/2,y+dy*.5);cells.lineTo(x-size/2,y+dy*.5);cells.closePath()
          }
        }
        shape(cells,null,'#393c3f',2.9);
        c.translate(0,1.3);shape(cells,null,'#171a1d',2.2);c.translate(0,-1.3);
        c.fillStyle=vertical(24,178,'#000b','#0000','#0004','#000b');c.fillRect(0,0,1000,190)
      });
      edge(d,vertical(15,185,'#07090b','#16191b','#070808','#858989'),6)
    }
    // The automatic kit follows the underside of the original fascia so
    // the car's own headlights, intake, grille and registration stay visible.
    function splitter() {
      const tint=carbon?'#ce2118':silver?'#dddfe3':'#697076';
      const blade=rs?'M0 10 L45 40 L214 115 L237 122 Q500 150 763 122 L786 115 L955 40 L1000 10 L998 180 L931 202 Q500 229 69 202 L2 180Z'
        :'M2 32 Q73 135 205 138 Q500 145 795 138 Q927 135 998 32 L994 182 Q500 236 6 182Z';
      panel(blade,25,206);
      mirror(()=>{
        shape('M7 64 Q58 135 194 155 L168 161 L9 134Z',gloss(77,154));
        edge('M6 38 Q57 127 200 142',rimLight,2);
        if(rs){
          shape('M4 20 L83 97 L119 143 L62 132 L8 89Z',gloss(33,142),'#050607',2);
          edge('M10 55 L60 114 L108 135',tint,5)
        }
      });
      shape('M2 156 Q499 210 998 156 L996 188 Q500 244 4 188Z',gloss(158,211),'#040607',2);
      edge('M2 156 Q499 210 998 156',rimLight,3);
      edge('M4 183 Q499 234 996 183',tint,carbon?8:3)
    }
    function front() {
      if(layer.splitter)return splitter();
      const bumper=rs
        ?'M8 3 L192 23 L235 44 L293 28 Q500 19 707 28 L765 44 L808 23 L992 3 L985 164 L999 192 L904 209 L500 217 L96 209 L1 192 L15 164 Z'
        :'M9 10 Q151 13 255 35 Q500 25 745 35 Q849 13 991 10 L985 181 Q854 207 500 215 Q146 207 15 181 Z';
      panel(bumper,0,207);
      grille(rs?'M276 44 Q500 31 724 44 L788 174 Q500 192 212 174Z'
        :'M260 54 Q500 44 740 54 L781 162 Q500 175 219 162Z',rs);
      mirror(()=>{
        const intake=rs?'M35 32 L184 48 L219 85 L172 167 L35 159Z'
          :'M41 49 Q135 50 216 72 L184 151 L43 145Z';
        grille(intake,true);
        edge(rs?'M38 27 L187 44 L222 80':'M40 43 Q135 43 219 65',rimLight,2);
        if(rs){
          shape('M18 45 L42 32 L65 133 L183 148 L171 166 L27 156Z',gloss(49,169));
          shape('M18 95 L184 105 L157 117 L29 110Z',gloss(95,119));
          edge('M26 96 L181 105','#a1b1b580',2);
          shape('M2 194 L8 142 L71 174 L188 175 L212 201Z',gloss(153,204));
          edge('M8 146 L71 175 L184 176',rimLight,2);
        }else{
          for(const y of [83,105,127]){
            shape('M35 '+y+' l168 8 l-9 10 l-153 -6 Z',gloss(y,y+17));
            edge('M43 '+y+' l152 8',rimLight,1.8)
          }
        }
        edge('M238 83 L191 166 L186 174','#ffffff22',3);
        edge('M205 167 L266 52','#0008',5)
      });
      if(rs)edge('M270 36 Q500 22 730 36',accent(26,39),6);
      shape('M1 179 L200 189 Q500 203 800 189 L999 179 L995 200 Q500 237 5 200Z',gloss(178,218),'#040607',2);
      edge('M6 182 L200 191 Q500 205 800 191 L994 182',rimLight,2);
      edge('M8 194 Q500 233 992 194',carbon?'#d93022':'#7f878a77',carbon?6:2);
      edge('M205 198 Q500 223 795 198','#ffffff28',2)
    }
    function exhaust(x,y,w) {
      c.save();c.translate(x,y);c.scale(w/100,w/100);
      const chrome=linear(-38,-31,39,39,'#53575a','#f7f7f0','#7e8386','#272727','#a7aaab','#edece5','#494a4a');
      circle(51,'#000b',null,0,2,4);
      circle(49,chrome,'#040506',2);
      circle(42,vertical(-45,45,'#e1e3dd','#7a7a78','#151515','#121315','#999c9b'));
      circle(39,vertical(-40,40,'#080806','#010100','#080806','#31312f','#111'));
      circle(33,null,'#0009',4);
      circle(46,null,'#ffffff44',1);
      c.restore()
    }
    function rear() {
      panel('M8 0 Q103 44 221 30 L287 12 Q500 5 713 12 L779 30 Q897 44 992 0 L982 146 Q915 193 760 194 L500 209 L240 194 Q85 193 18 146 Z',0,200);
      shape('M17 76 Q112 106 241 74 L289 52 Q500 33 711 52 L759 74 Q888 106 983 76 L976 146 Q902 188 717 193 L500 202 L283 193 Q98 188 24 146 Z',
        gloss(89,200),'#050608',3);
      edge('M23 63 Q116 89 236 61 L282 40 Q500 23 718 40 L764 61 Q884 89 977 63',carbon?'#d22619':rimLight,carbon?6:2);
      shape('M229 174 L294 51 Q500 38 706 51 L771 174 Q507 222 229 174',vertical(50,193,'#0f1213','#24272a','#0d0f10','#020203'));
      mirror(()=>{
        shape('M40 72 Q112 86 208 72 L248 158 L198 184 L65 166 L27 139Z','#030404');
        edge('M56 157 Q110 179 199 177 L243 156','#c8d0d53f',3);
        const fins=rs?[243,320,391,462]:[264,352,442];
        for(const x of fins){
          const inset=(500-x)*.15;
          const y= x<280?200:217;
          c.save();c.translate(x,0);
          shape('M-16 158 L'+inset+' 73 L'+(inset+6)+' 65 L11 164 L-2 '+y+' L-15 '+(y-7)+'Z',
            linear(-19,145,16,148,'#111315','#4b4e50','#0e1011','#020203'),'#050708',2);
          edge('M'+(inset+5)+' 72 L1 160 L-4 '+(y-3),'#c4cbd145',1.8);
          c.restore()
        }
        if(rs){exhaust(89,125,93);exhaust(184,130,93)}
        else{
          c.save();c.translate(136,128);c.scale(1.65,.88);exhaust(0,0,103);c.restore()
        }
      });
      if(rs){
        shape('M451 65 L549 65 L544 98 L456 98Z','#080708','#46494b',2);
        for(let j=0;j<3;j++)for(let i=0;i<12;i++)
          circle(2.8,j===0?'#bf2a20':'#821510',null,0,462+i*7,74+j*8)
      }
    }

    function side() {
      const strip = rs ? 'M0 5 L74 23 L901 23 L992 1 L1000 67 L907 70 L88 70 L0 60Z'
        :'M5 11 Q101 21 186 21 L861 21 L995 7 L996 58 L921 67 L67 67 L2 57Z';
      panel(strip,14,68);
      shape('M2 42 L73 49 L909 49 L998 37 L998 62 L921 70 L73 70 L2 61 Z',gloss(44,71));
      edge('M9 49 L91 56 L917 56 L990 44',carbon?'#ce2416':rimLight,carbon?6:2);
      edge('M74 25 L906 25',rimLight,1.8);
      if(rs)mirror(()=>{
        shape('M1 3 L21 6 L108 49 L77 63 L3 57Z',gloss(1,63),'#040607',2);
        edge('M3 5 L17 7 L100 48',rimLight,1.5)
      })
    }
    function spoiler() {
      if(layer.profile){
        if(rs){
          shape('M451 55 L650 48 L554 188 L342 199Z',gloss(52,190));
          panel('M8 37 Q514 80 941 3 L998 56 Q687 126 78 87Z',9,98);
          edge('M33 47 Q530 86 943 13',rimLight,5)
        }else{
          panel('M0 98 Q525 89 941 7 Q988 0 999 60 L983 97 Q370 117 0 98Z',7,102);
          edge('M200 86 Q608 71 943 12',rimLight,3)
        }
        return
      }
      if(!rs){
        panel('M2 8 Q500 59 998 8 L988 61 Q956 76 879 87 Q500 131 121 87 Q44 76 12 61Z',7,106);
        edge('M7 15 Q500 69 993 15',rimLight,4);
        edge('M48 47 Q500 119 952 47',carbon?'#a8271e':'#dce4ef29',3);
        edge('M17 62 Q140 104 500 104 Q860 104 983 62','#03040582',6);
        return
      }
      mirror(()=>{
        shape('M208 181 L292 176 L322 191 L317 199 L197 195 L195 188 Z',gloss(174,199));
        shape('M220 189 L249 60 L303 66 L277 187 Z',linear(218,160,287,171,'#050505','#474d4f','#161819','#050507','#43474c'));
        edge('M228 176 L252 78','#c5c6c651',2);
        shape('M236 180 L275 83 L285 83 L266 180 Z','#000a')
      });
      panel('M17 23 Q500 70 983 23 L977 93 Q750 109 500 109 Q250 109 23 93 Z',24,108);
      edge('M22 30 Q500 77 978 30',rimLight,3);
      edge('M30 81 Q500 115 970 81',carbon?'#bc2217':'#ced7da35',4);
      mirror(()=>{
        shape('M1 1 L33 8 L49 87 L36 108 L15 103 Z',linear(4,51,46,46,'#121315','#555a5d','#0d0e0e','#020404'));
        edge('M4 5 L30 11 L43 85',rimLight,2)
      })
    }
    c.save();
    try {
      c.scale(width/1000,height/h);
      c.lineJoin='round';c.lineCap='round';
      ({rim:wheel,front,side,rear,spoiler})[kind]();
    } finally { c.restore() }
  }
  window.PartArt=Object.freeze({draw});
})();
