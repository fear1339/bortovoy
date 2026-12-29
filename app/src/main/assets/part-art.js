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
        ['#191a1c','#414346','#838688','#c6cacc','#fcfdff'],
        ['#0c0d0e','#27292b','#505254','#92979a','#e3e6e8'],
        ['#26180e','#5d3c21','#956637','#d59f60','#ffe2ad']
      ];
      const [dark,base,metal,light,hi]=palette[finish]||palette[0];
      // The editor projects the face to an ellipse. Shift the recessed parts
      // independently along the axle so the far barrel is visible at an angle.
      const depth=Math.max(-1,Math.min(1,Number(layer.rimDepth)||0));
      const hub=depth*48;
      const polish=linear(-310,-415,185,470,metal,hi,base,light,[.46,metal],[.54,dark],light,base,hi,metal);
      circle(500,radial(500,'#080809',[.975,'#080809'],[.992,'#0a0a0ae0'],'#07070860'));
      circle(490,polish);
      circle(482,vertical(-480,480,base,dark,'#060607',base,metal));
      circle(462,vertical(-462,462,'#080809','#1c1c1c','#090a0b','#111214',base));
      c.save();
      const barrel=new Path2D();barrel.arc(0,0,461,0,turn);c.clip(barrel);
      circle(447,null,'#0a0b0ca6',11,depth*25);
      circle(425,null,'#b6b8bd35',4,depth*52);
      circle(416,vertical(-416,416,'#040404','#131315','#060707'),'#060606',8,depth*68);
      c.save();c.translate(depth*88,0);
      // Slightly warm steel with a directional reflection and circular wear.
      circle(352,linear(-280,-320,300,215,'#181818','#393734','#62615d','#2d2c2a','#51504d','#1b1b1b'),'#101010',10);
      for(let i=202;i<350;i+=5)circle(i,null,i%3?'#1a19182b':'#ffffed18',1.7);
      repeat(24,()=>{
        for(let i=0;i<4;i++)circle(6,'#101011','#d4cbb951',1.6,7*i*i-25,224+34*i);
        edge('M-14 208 Q42 259 87 325','#1c1b19b3',3)
      });
      circle(199,vertical(-203,203,'#0b0c0d','#474544','#181919'),'#111',8);
      repeat(12,()=>circle(10,'#161616','#625d57',2,0,178));
      c.restore();
      c.save();c.translate(depth*61,0);c.rotate(-.09);
      const caliper='M254 -118 L269 -181 Q299 -203 354 -177 Q380 -154 390 -83 L390 106 Q381 163 348 186 Q310 198 269 172 L248 117 L249 44 L268 20 L268 -27 L249 -52Z';
      shape(caliper,linear(246,0,392,0,'#700604','#ef3220','#b40806','#fc3622','#6b0605'),'#120a08',9);
      shape('M281 -154 Q318 -177 348 -159 L371 -70 L372 80 L347 156 Q310 173 280 146 L302 58 L302 -59Z',
        vertical(-160,160,'#990809','#f63221','#c60c07','#ef2413','#740402'));
      edge('M275 -165 Q317 -190 353 -160 L373 -103','#ff9986b0',5);
      edge('M322 -77 L323 76 M337 -77 L338 76','#f3e9e3b8',5);
      for(const y of [-112,112])circle(11,'#500504','#f65c47',3,277,y);
      c.restore();
      circle(462,radial(462,'#000b',[.47,'#0003'],[.75,'#0001'],[.91,'#0004'],'#000b'));
      circle(462,vertical(-462,462,'#0009',[.48,'#0001'],'#0003'));
      const spokeCount=[5,12,9][style];
      const forms=[
        ['M-53 -72 Q-56 -193 -97 -291 L-170 -443 L-113 -456 L-36 -298 Q-19 -258 0 -241 Q19 -258 36 -298 L113 -456 L170 -443 L97 -291 Q56 -193 53 -72Z',
         'M-39 -92 Q-44 -187 -84 -292 L-153 -444 L-125 -454 L-50 -293 Q-11 -209 -7 -97Z',
         'M-39 -92 Q-44 -187 -84 -292 L-153 -444'],
        ['M-31 -81 Q-40 -239 -190 -431 L-95 -463 Q15 -262 22 -83Z',
         'M-16 -95 Q-26 -249 -167 -441 L-114 -455 Q-3 -255 6 -105Z',
         'M-16 -95 Q-26 -249 -167 -441'],
        ['M-28 -96 Q-42 -193 -108 -276 L-54 -466 L-14 -470 L-54 -292 L0 -211 L54 -292 L14 -470 L54 -466 L108 -276 Q42 -193 28 -96Z',
         'M-15 -114 Q-26 -191 -92 -278 L-43 -469 L-26 -469 L-70 -289 L-6 -193 L-6 -124Z',
         'M-15 -114 Q-26 -191 -92 -278 L-43 -469']
      ][style];
      if(!forms){c.restore();return}
      const [profile,face,bevel]=forms.map(d=>new Path2D(d));
      // Keep the spoke tips on the outer ring while the roots follow the hub.
      function spokes(offset,drop,fn){
        repeat(spokeCount,i=>{
          const angle=i*turn/spokeCount,cos=Math.cos(angle),sin=Math.sin(angle);
          const dx=hub*cos/370,dy=-hub*sin/370;
          c.save();
          c.translate(offset*cos+drop*sin,drop*cos-offset*sin);
          c.transform(1,0,dx,1+dy,460*dx,460*dy);
          fn(angle);
          c.restore()
        })
      }
      spokes(depth*44,18,()=>shape(profile,'#030404a8','#0304045c',14));
      spokes(depth*24,4,()=>shape(profile,vertical(-458,-90,'#0a0b0b',dark,'#111214'),'#070708',4));
      spokes(0,0,angle=>{
        shape(profile,linear(-89,-150,81,-157,dark,base,dark,base,'#121315'),dark,3);
        function facet(side){
          const normal=Math.cos(angle-.54)*side;
          const gleam=normal>.3?hi:normal>-.5?light:metal;
          const band=.39+.18*Math.sin(angle+.5);
          const streak=linear(-80,-460,-14,-92,base,[.1,metal],[band,gleam],[band+.15,metal],[.77,base],[.9,gleam],base);
          c.save();c.scale(side,1);
          shape(face,streak);
          edge(bevel,linear(-85,-446,-16,-98,light,hi,metal,hi,base),5.2);
          c.restore()
        }
        facet(1);
        if(style!==1)facet(-1)
      });
      c.restore();
      circle(471,null,polish,16);
      circle(482,null,hi,2.4);
      circle(456,null,dark,4);
      circle(462,null,linear(155,-420,-270,430,base,hi,dark,metal,hi),3);
      c.save();c.translate(hub,0);
      circle(133,radial(133,dark,[.58,base],[.83,dark],[.93,metal],'#0000'));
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
      circle(31,null,light,3);
      edge('M-21 -12 L-3 15 L16 -13 M-3 15 L22 6',vertical(-15,15,hi,metal),6);
      c.restore();
      circle(494,linear(0,-500,-45,510,'#0009',[.28,'#0002'],[.48,'#0000'],[.72,'#fff1'],'#06060735'));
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
        const trim=kind==='side'||kind==='spoiler';
        for(let x=-h;x<1000+h;x+=trim?9:6){twill.moveTo(x,top);twill.lineTo(x+bottom-top,bottom)}
        c.setLineDash([6,3]);shape(twill,null,trim?'#dce4ef38':'#c7c8c914',trim?3.5:2.4);c.setLineDash([])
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
      const strip=rs?'M3 9 L94 18 L849 18 L992 5 L998 59 L922 67 L65 67 L1 61Z'
        :'M6 13 Q101 20 186 20 L861 20 L992 8 L996 58 L921 65 L67 65 L2 57Z';
      // Narrow contact band under the door and a recessed lower return.
      shape('M3 1 L995 1 L995 36 L3 36Z',vertical(1,28,'#03030400','#0708095c','#030406ea'));
      shape('M4 35 L996 35 L984 69 Q515 74 9 69Z',vertical(35,72,'#060607','#050506c9','#0000'));
      panel(strip,6,70);
      clipped(strip,()=>{
        shape(strip,linear(0,0,997,21,'#060709ad','#0002','#c6d3db0b','#0006','#0001','#060709b8'));
        shape('M0 30 Q62 39 176 39 L807 39 Q916 34 1000 16 L1000 64 L0 64Z',
          vertical(22,61,'#01020425','#040506c9','#10111485','#030405'));
        edge('M5 16 L99 24 L853 24 L985 12',rimLight,2.1);
        edge('M70 27 L932 27',linear(70,0,932,0,'#fff0','#dde5ed6b','#fff0','#d3e2f03d','#fff0'),2.3);
        if(rs){
          shape('M764 46 L930 21 L999 9 L998 48 L894 56Z',linear(782,47,994,11,'#181a1b','#515558','#111315','#030405'));
          edge('M765 47 L926 22 L988 12',rimLight,2);
          shape('M2 11 L68 27 L129 51 L9 47Z',gloss(13,50));
          edge('M8 16 L68 30 L124 50','#a9b7bc4d',2)
        }
        shape('M0 44 L79 50 L896 50 L1000 39 L1000 69 L0 69Z',gloss(47,68));
        edge('M2 44 L79 50 L896 50 L998 39',rimLight,2);
        const stripe='M0 54 L75 61 L915 61 L1000 52';
        edge(stripe,'#020304',8);
        edge(stripe,carbon?linear(0,0,1000,0,'#bc140e','#ff3529','#f91b10','#ff4936','#b8150f'):rimLight,carbon?6.5:2)
      })
    }
    function spoiler() {
      if(layer.profile){
        if(rs){
          shape('M239 183 L636 176 L655 198 L211 199Z',vertical(176,199,'#06060600','#060606cf','#04040440'));
          shape('M294 185 L418 72 L609 63 L528 185Z',linear(317,156,577,191,'#080909','#424649','#101214','#020303'));
          edge('M306 181 L421 80',rimLight,5);
          shape('M254 178 L558 173 L612 185 L604 191 L243 193Z',gloss(172,192));
          panel('M8 37 Q514 80 941 3 L998 56 Q687 126 78 87Z',9,98);
          edge('M33 47 Q530 86 943 13',rimLight,5);
          shape('M69 75 Q566 111 987 42 L998 56 Q687 126 78 87Z',gloss(52,92));
          edge('M85 76 Q591 111 986 44',carbon?'#cb1f13':rimLight,4)
        }else{
          shape('M12 79 L995 76 L992 108 L19 108Z',vertical(76,108,'#06060600','#050506cc','#02020400'));
          panel('M5 88 Q542 69 886 11 Q984 -7 997 38 L989 87 Q531 106 5 88Z',6,100);
          shape('M28 88 Q511 79 946 41 L995 38 L987 86 Q550 103 28 88Z',vertical(36,94,'#171a1d24','#040505a6','#0c0d0e76'));
          edge('M125 86 Q569 71 906 14 Q972 6 986 30',rimLight,3);
          edge('M79 90 Q551 100 987 86','#060708ab',4)
        }
        return
      }
      if(!rs){
        const lip='M5 51 Q22 22 107 18 Q506 -11 916 17 Q981 22 995 46 L990 86 Q502 67 22 89Z';
        const seat='M24 89 Q510 66 986 86';
        edge(seat,linear(7,0,1000,0,'#05050600','#05050648','#05050648','#05050600'),33);
        edge(seat,'#04040542',19);
        edge(seat,'#020203bd',10);
        panel(lip,0,90);
        clipped(lip,()=>{
          shape(lip,linear(0,0,1000,0,'#08080ac7','#0002','#b3c2cf0a','#0002','#030304aa'));
          shape('M2 57 Q45 37 148 33 Q514 13 919 32 Q982 33 998 45 L998 94 L2 96Z',
            vertical(24,92,'#03040550','#060707a1','#0b0c0d42','#020304bc'));
          edge('M11 45 Q50 21 164 20 Q502 -1 910 20 Q971 22 988 41',
            linear(7,0,990,0,'#fff0',rimLight,'#fff3',rimLight,'#fff0'),4);
          edge('M47 78 Q490 57 981 74','#c4cbd329',2)
        });
        return
      }
      mirror(()=>{
        shape('M175 178 L335 180 L350 199 L159 199Z',vertical(178,200,'#04040500','#050506bd','#02020338'));
        shape('M208 181 L292 176 L322 191 L317 199 L197 195 L195 188 Z',gloss(174,199));
        shape('M220 189 L249 60 L303 66 L277 187 Z',linear(218,160,287,171,'#050505','#474d4f','#161819','#050507','#43474c'));
        edge('M228 176 L252 78','#c5c6c651',2);
        shape('M236 180 L275 83 L285 83 L266 180 Z','#000a');
        shape('M239 102 L297 93 L285 136 L231 142Z',vertical(100,136,'#000c','#0000'))
      });
      panel('M17 23 Q500 70 983 23 L977 93 Q750 109 500 109 Q250 109 23 93 Z',24,108);
      shape('M20 53 Q500 87 980 53 L977 93 Q750 109 500 109 Q250 109 23 93 Z',
        vertical(57,110,'#0404050a','#030404a6','#090b0dc1'));
      edge('M22 30 Q500 77 978 30',rimLight,3);
      edge('M30 81 Q500 115 970 81',carbon?'#e22416':'#ced7da35',5);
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
