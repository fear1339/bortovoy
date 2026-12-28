// Open cabin study, metres. Front is -X, the driver's side is +Z.
window.buildCabin = function buildCabin(model,trim='stock') {
  const T=THREE, kia=model==='kia', sport=trim==='sport';
  const cabin=new T.Group();
  cabin.name=kia?'Cerato BD · Салон':'Polo Sedan · Салон';
  const {sin,cos,abs,pow,PI}=Math, tau=2*PI;
  const mix=(a,b,t)=>a+(b-a)*t;
  const sp=(v,n)=>Math.sign(v)*pow(abs(v),n);
  const sq=x=>x*x;
  const bell=(a,b,w)=>Math.exp(-sq((a-b)/w));
  const profiles={
    stock:[0x45484b,0x35373a,0x515459,0x8c9196],
    sport:[0x202126,0x121418,0x343338,0xd4202e],
    tan:[0xac562e,0x753820,0xbc6c3e,0xf0bc88],
    ivory:[0xe6d7bf,0xbda891,0xf6e9d2,0xa18b72]
  };
  const palette=profiles[trim]||profiles.stock;
  const material=(color,roughness=.54,metalness=.02,emissive=0)=>
    new T.MeshStandardMaterial({color,roughness,metalness,emissive,side:T.DoubleSide});
  const leather=material(palette[0],.49), bolster=material(palette[1],.53);
  const centre=material(palette[2],.64), thread=material(palette[3],.65);
  const suede=material(0x17191d,.9),shell=material(0x1e2228,.47);
  const rubber=material(0x0e1013,.82), piano=material(0x080a0c,.19,.32);
  const carpet=material(0x2d3034,.96), alloy=material(0xa6abb3,.285,.78);
  const satin=material(0x62676e,.37,.57),red=material(0xb51022,.48);
  const lit=material(0xddedf3,.33,.15,0x899aa9),blue=material(0x30597e,.41,.13,0x143352);
  const batches=new Map();
  function grid(mat,n,m,fn){
    if(!batches.has(mat))batches.set(mat,{positions:[],indices:[]});
    const {positions:p,indices:i}=batches.get(mat),base=p.length/3;
    for(let j=0;j<=m;j++)for(let k=0;k<=n;k++){
      const xyz=fn(k/n,j/m,k,j);
      p.push(xyz[0],xyz[1],xyz[2]);
      if(k<n && j<m){
        const a=base+(n+1)*j+k,b=a+n+1;
        i.push(a,b,a+1,b,b+1,a+1);
      }
    }
  }
  // Superellipsoids make radiused panels with gently convex faces.
  function pod(mat,x,y,z,a,b,c,p=.31,tilt=0,n=16,m=10){
    grid(mat,n,m,(u,v)=>{
      const t=(v-.5)*PI,lat=sp(cos(t),p),h=sp(sin(t),p)*b;
      return [x+a*lat*sp(cos(u*tau),p)+tilt*h,y+h,z+c*lat*sp(sin(u*tau),p)];
    });
  }
  function tube(mat,r,n,path,l=5){
    const points=Array.from({length:n+1},(_,i)=>new T.Vector3(...path(i/n)));
    let up;
    const rings=points.map((p,i)=>{
      const d=points[Math.min(n,i+1)].clone().sub(points[Math.max(0,i-1)]).normalize();
      if(!up)up=Math.abs(d.y)>.94?new T.Vector3(1,0,0):new T.Vector3(0,1,0);
      const ortho=d.clone().cross(up).normalize();
      up=ortho.clone().cross(d).normalize();
      return [p,up,ortho];
    });
    grid(mat,n,l,(u,v,k)=>{
      const [p,a,b]=rings[k];
      return p.clone().addScaledVector(a,r*cos(tau*v)).addScaledVector(b,r*sin(tau*v)).toArray();
    });
  }
  const line=(mat,r,a,b)=>tube(mat,r,1,t=>a.map((v,i)=>mix(v,b[i],t)));
  const circle=(mat,r,x,y,z,R,tilt=0,n=28,sides=5)=>
    tube(mat,r,n,t=>[x+R*tilt*sin(t*tau),y+R*sin(t*tau),z+R*cos(t*tau)],sides);
  const button=(mat,x,y,z,r,depth=.009)=>pod(mat,x,y,z,depth,r,r,.93,0,12,6);

  // Carpeted monocoque, centre tunnel, sill protectors and lower door cards.
  pod(rubber,0,.043,0,1.30,.043,.773,.18,0,24,8);
  pod(suede,-.02,.08,0,1.255,.031,.746,.22);
  pod(shell,-.32,.154,0,.813,.092,.146,.35);
  for(const s of [-1,1]){
    const z=.417*s;
    pod(shell,0,.112,.749*s,1.209,.067,.041,.24);
    for(const x of [-.58,.703]){
      pod(satin,x,.175,.75*s,x<0?.309:.205,.007,.023,.24);
      line(rubber,.003,[x-.15,.182,.75*s],[x+.15,.182,.75*s]);
      pod(carpet,x,.115,z,x<0?.407:.241,.011,.254,.19);
    }
    for(const [x,w] of [[-.587,.548],[.607,.581]]){
      pod(shell,x,.22,.774*s,w,.118,.035,.28);
      pod(bolster,x,.292,.757*s,w-.075,.052,.025,.5);
      tube(thread,.0024,18,t=>[x+(2*t-1)*(w-.114),.317-.018*sin(t*PI),.734*s]);
      pod(leather,x+.023,.342,.753*s,w*.58,.039,.037,.42);
      pod(piano,x-.041,.38,.749*s,.099,.009,.024,.39);
      line(alloy,.0038,[x-.061,.391,.747*s],[x+.009,.39,.747*s]);
    }
    // Footwell kick panel and runner rails.
    pod(shell,-1.147,.322,z,.106,.236,.338,.37,-.14);
    for(const offset of [-.162,.162])pod(satin,-.224,.139,z+offset,.312,.021,.022,.28);
  }
  for(const z of [.286,.426,.57]){
    line(shell,.009,[-1.056,.351,z],[-.936,.212,z]);
    pod(satin,-.926,.205,z,.013,.046,z<.34?.023:.044,.21,-.37);
    for(let j=-1;j<2;j++)line(rubber,.004,[-.91-.008*j,.206+j*.02,z-.019],[-.91-.008*j,.206+j*.02,z+.019]);
  }

  // Let the surface descriptions also drive the piping and pleats so they
  // follow the upholstery while the headrests and bolsters remain separate.
  function cushion(z,x0,x1,y,w,rear){
    const skin=(u,t,d=0)=>{
      const edge=abs(u),ht=y+.051*bell(t,.1,.54)-.026*pow(2*t-1,8)
         +.012*sq(edge)-.005*sq(sin(t*PI*5))-.014*pow(edge,8);
      return [mix(x0,x1,t),ht+d,z+w*u*(1-.073*t)];
    };
    grid(centre,18,40,(a,t)=>skin(a*2-1,t));
    for(let j=0;j<4;j++)tube(bolster,.0021,12,t=>skin(1.91*t-.955,.22+.181*j,.001));
    for(const s of [-1,1]){
      const u1=w+.053;
      pod(leather,(x0+x1)/2,y+.009,z+s*u1,(x1-x0)*.51,.066,.067,.56,-.1,18,10);
      tube(thread,.0027,19,t=>skin(s*.92,.012+t*.975,.003));
      tube(sport?red:bolster,.0036,18,t=>[mix(x0+.027,x1-.025,t),y+.068-.032*sq(t*2-1),z+s*(u1+.029)]);
    }
    pod(leather,(x0+x1)/2,y-.054,z,(x1-x0)*.51,.057,w+.09,.44);
    if(!rear)pod(shell,(x0+x1)/2,y-.096,z,(x1-x0)*.477,.059,w+.079,.41);
  }
  function backrest(z,x,y,h,w,rear){
    const lean=rear?.203:.238;
    const skin=(u,t,d=0)=>{
      const side=abs(u),dx=.009*bell(t,.55,.3)-.023*bell(t,.18,.16)
        -.006*sq(side)+.01*pow(side,8)+.004*sq(sin(t*PI*6));
      return [x+lean*t*h+dx-d,y+t*h,z+w*u*(1-.069*t+.058*bell(t,.75,.19))];
    };
    pod(bolster,x+.048+h*lean/2,y+h*.51,z,.077,h*.551,w+.088,.32,lean,20,12);
    grid(centre,20,44,(a,t)=>skin(2*a-1,t,.057));
    for(const s of [-1,1]){
      grid(centre,1,18,(a,t)=>skin(s,t,.057-.056*a));
      grid(centre,10,1,(a,v)=>skin(a*2-1,s<0?0:1,.057-.056*v));
    }
    for(let j=1;j<=5;j++){
      tube(bolster,.0023,16,t=>skin(t*1.95-.975,j/6,.058));
    }
    for(const s of [-1,1]){
      const section=(u,t,k=1)=>{
        const a=tau*u,band=sp(sin(PI*t),.41);
        const depth=(.059+.027*bell(t,.205,.157)+.022*bell(t,.79,.208))*(sport?1.17:1);
        const offset=w+.045+.01*bell(t,.72,.133)-.018*bell(t,1,.11);
        return [x-.008+lean*h*t-depth*band*sp(cos(a),.58)*k,y+(1.065*t-.03)*h,
          z+s*(offset+.068*band*sp(sin(a),.57)*k)];
      };
      grid(leather,18,19,(u,t)=>section(u,t));
      tube(thread,.0028,22,t=>section(.956,.042+.932*t,1.015));
      tube(sport?red:bolster,.0038,22,t=>section(.095,.05+.891*t,1.018));
      tube(thread,.002,19,t=>skin(.891*s,t*.973+.006,.059));
      if(sport)grid(red,8,2,(u,v)=>skin(s*(.19+.44*u),.8+.022*v,.059));
      line(alloy,.009,[x+.041+h*lean,y+h*.978,z+s*.068],[x+.04+h*lean,y+h+.143,z+s*.068]);
    }
    const hx=x+.033+lean*h,hy=y+h+.136;
    pod(leather,hx,hy,z,.081,.099,.151,.48,.16,20,12);
    pod(bolster,hx+.053,hy+.008,z,.035,.081,.134,.55,.15);
    tube(thread,.0022,36,t=>[hx-.023+.014*sin(t*tau),hy+.099*sp(sin(t*tau),.47),z+.151*sp(cos(t*tau),.47)]);
  }
  // Two adjustable buckets and a split bench with a fold-down centre armrest.
  for(const s of [-1,1]){
    const z=s*.425;
    cushion(z,-.572,.019,.287,.166,false);
    backrest(z,-.012,.311,.608,.166,false);
    pod(shell,-.046,.264,s*.163,.035,.068,.025,.41,.15);
    pod(red,-.047,.33,s*.163,.027,.014,.019,.4);
    pod(satin,-.31,.203,s*.683,.073,.018,.009,.4);
    pod(shell,-.308,.205,s*.694,.06,.012,.009,.39);
    cushion(z,.491,1.045,.321,.171,true);
    backrest(z,1.016,.356,.526,.171,true);
    line(suede,.014,[1.171,.912,s*.653],[1.003,.343,s*.531]);
    pod(shell,.888,.395,s*.172,.031,.045,.02,.32);
    pod(red,.887,.436,s*.172,.023,.011,.017,.32);
  }
  pod(leather,.783,.282,0,.321,.086,.695,.27);
  pod(bolster,1.158,.623,0,.093,.297,.699,.24,.188);
  pod(leather,1.09,.626,0,.055,.253,.164,.39,.196);
  pod(leather,1.204,.966,0,.068,.065,.114,.51);
  pod(satin,1.046,.815,0,.006,.014,.051,.51);

  // Dashboard with two different instrument panel layouts.
  pod(shell,-1.152,.559,0,.171,.189,.752,.36);
  pod(shell,-1.135,.743,0,.204,.082,.756,.43,0,26,12);
  pod(bolster,-.999,.56,-.406,.066,.114,.31,.33);
  pod(piano,-.934,.619,-.401,.01,.015,.086,.4);
  line(alloy,.006,[-.918,.623,-.469],[-.918,.623,-.335]);
  tube(alloy,.011,24,t=>[-.958+.018*sin(PI*t),.681+.016*sin(PI*t),mix(-.697,.68,t)]);
  function vent(y,z){
    pod(satin,-.938,y,z,.027,.051,.076,.35);
    pod(rubber,-.92,y,z,.019,.045,.071,.32);
    for(let k=-2;k<=2;k++)line(satin,.0028,[-.9,y+k*.015,z-.062],[-.9,y+k*.015,z+.062]);
    pod(alloy,-.894,y,z,.004,.005,.021,.3,0,8,6);
  }
  for(const s of [-1,1]){
    if(kia){
      circle(alloy,.009,-.933,.74,.651*s,.056);
      button(rubber,-.927,.74,.651*s,.05,.019);
      for(let j=-1;j<=1;j++)line(satin,.004,[-.906,.74+j*.019,.651*s-.043],[-.906,.74+j*.019,.651*s+.043]);
    }else vent(.73,.65*s);
    vent(kia?.69:.751,s*.092);
  }
  pod(shell,-.944,.581,0,.102,.164,.174,.26,-.33);
  pod(piano,-.866,.547,0,.038,.115,.159,.29,-.265);
  if(kia){
    pod(satin,-1.025,.878,0,.037,.106,.177,.26,-.2);
    pod(piano,-1.012,.879,0,.032,.099,.172,.17,-.2);
    pod(blue,-.983,.887,0,.009,.077,.148,.16,-.2);
    for(const s of [-1,1]){
      tube(lit,.0028,15,t=>[-.977-.025*t,.826+.115*t,s*.101-.069*sin(4*t)]);
    }
    line(lit,.003,[-.966,.82,.018],[-.988,.931,-.014]);
  }else{
    pod(satin,-.909,.647,0,.041,.059,.148,.23,-.22);
    pod(piano,-.886,.644,0,.03,.051,.142,.25,-.22);
    pod(blue,-.851,.653,0,.01,.024,.078,.2);
    for(const s of [-1,1])button(alloy,-.843,.642,s*.116,.022);
  }
  for(const dz of [-.092,0,.092]){
    const y=kia?.514:.50;
    button(alloy,-.807,y,dz,.034);
    button(piano,-.795,y,dz,.029);
    line(lit,.002,[-.785,y+.018,dz],[-.785,y+.027,dz]);
  }
  for(let i=-3;i<=3;i++)pod(i?rubber:red,-.817,.57,.036*i,.011,.009,.014,.3,0,8,6);

  // Instrument binnacle, dials with indices, steering rim, three spokes and hub.
  const driver=.406;
  pod(shell,-.998,.785,driver,.154,.126,.184,.52);
  pod(piano,-.865,.77,driver,.031,.106,.176,.45);
  for(const s of [-1,1]){
    const z=driver+s*.085;
    circle(satin,.007,-.833,.77,z,.068);
    for(let k=0;k<12;k++){
      const t=tau*(k/14-.135);
      line(lit,.0021,[-.829,.77+.051*sin(t),z+.051*cos(t)],[-.829,.77+.061*sin(t),z+.061*cos(t)]);
    }
    line(red,.0028,[-.825,.77,z],[-.825,.792,z+.049*s]);
  }
  pod(shell,-.805,.643,driver,.142,.057,.061,.63);
  const cx=-.669,cy=.699,tilt=-.42;
  const steer=(a,r,d=0)=>[cx+r*tilt*sin(a)+d,cy+r*sin(a),driver+r*cos(a)];
  circle(shell,.021,cx,cy,driver,.177,tilt,48,9);
  circle(sport?red:thread,.0027,cx+.015,cy,driver,.165,tilt,48);
  for(const a of [-PI/2,-.12,PI+.12]){
    tube(shell,.027,6,t=>steer(a,.052+.116*t,-.029*(1-t)),8);
    tube(alloy,.0059,6,t=>steer(a+.073,.055+.10*t,.011-.029*(1-t)));
  }
  pod(shell,cx-.008,cy,driver,.044,.069,.083,.46,tilt);
  if(kia){
    pod(piano,cx+.036,cy,driver,.006,.019,.038,.88,tilt);
    tube(alloy,.0025,20,t=>[cx+.041-.008*sin(t*tau),cy+.019*sin(t*tau),driver+.038*cos(t*tau)]);
    for(const dz of [-.016,0,.016])line(alloy,.002,[cx+.042,cy-.008,driver+dz-.004],[cx+.04,cy+.008,driver+dz+.004]);
  }else{
    circle(alloy,.003,cx+.038,cy,driver,.025,tilt);
    for(const s of [-1,1]){
      line(alloy,.0023,[cx+.04,cy,driver],[cx+.033,cy+.021,driver+s*.011]);
      line(alloy,.0023,[cx+.039,cy+.005,driver+s*.021],[cx+.049,cy-.018,driver+s*.011]);
      line(alloy,.0023,[cx+.049,cy-.018,driver+s*.011],[cx+.043,cy-.004,driver]);
    }
  }
  // Centre console and upholstered shift boot.
  pod(shell,-.347,.255,0,.519,.081,.134,.22);
  pod(satin,-.525,.329,0,.276,.02,.119,.23);
  pod(piano,-.525,.343,0,.266,.013,.108,.26);
  grid(bolster,26,8,(u,t)=>[-.528+.022*t+(.098-.072*t)*cos(u*tau),.356+.112*t,.067*(1.1-.79*t)*sin(u*tau)]);
  tube(thread,.0024,6,t=>[-.529+.022*t,.356+.112*t,-.069*(1.1-.79*t)]);
  pod(shell,-.505,.493,0,.048,.045,.041,.63);
  pod(alloy,-.506,.525,0,.039,.015,.033,.69);
  for(const x of [-.276,-.151]){
    pod(piano,x,.343,0,.051,.013,.051,1);
    tube(satin,.004,18,t=>[x+.052*cos(t*tau),.354,.052*sin(t*tau)]);
  }
  pod(shell,.054,.343,0,.151,.092,.124,.28);
  pod(leather,.054,.439,0,.153,.042,.124,.37);
  for(const s of [-1,1])line(thread,.0024,[-.058,.478,.094*s],[.166,.478,.094*s]);
  for(const [mat,data] of batches){
    const geo=new T.BufferGeometry();
    geo.setAttribute('position',new T.Float32BufferAttribute(data.positions,3));
    geo.setIndex(data.indices);geo.computeVertexNormals();
    cabin.add(new T.Mesh(geo,mat));
  }
  return cabin;
};
