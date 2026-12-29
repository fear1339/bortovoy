// The only outbound path is a native per-photo confirmation dialog. JS never receives a key.
(() => {
 'use strict';
 const available=()=>typeof window.CloudEdit?.start==='function';
 const views={front:'front',front3:'front three-quarter',side:'profile',back3:'rear three-quarter',rear:'rear'};
 const cars={polo:'Volkswagen Polo Sedan 2012 (Russian-market pre-facelift four-door, NOT the hatchback)',
   kia:'Kia Cerato IV BD 2018 pre-facelift four-door sedan'};
 const rims=[
   'five pairs of bifurcated, slender Y spokes, machined satin silver faces, graphite recessed sides and pockets',
   'twelve swept directional turbine blades in satin graphite with machined silver leading edges',
   'fine intersecting diamond mesh spokes in dark gunmetal with a polished silver outer rim'
 ];
 function prompt(profile,view,look){
   const lines=[
     'Make one photorealistic edit of this exact photograph. Keep this very same vehicle, paint, badges, doors, windows, lights, hood, number plate characters, proportions, stance, reflections and wear.',
     'Keep the original framing, aspect ratio, lens perspective, camera height, background, people, lighting and ground. Preserve every unmodified part. Never change the viewpoint. No text overlays, logos added, collage or border.',
     'Vehicle hint: '+(cars[profile]||'same car as photographed')+'. View hint: '+(views[view]||'infer from photo')+'. Trust the photograph over these hints. Apply ONLY visible changes from this build:'
   ];
   if(look.kit===1)lines.push(
     'Custom OEM-quality RS body kit. COMPLETELY REPLACE the factory front bumper cover from the seams directly below the headlamps and upper grille down to its lowest edge, and around both corners all the way to the front arches. Remove the entire old lower grille, factory fog recesses, trim and plastic. A lip alone is insufficient.',
     'Sculpt a new body-colour bumper with crisp angular shoulders, a wide deep trapezoidal black honeycomb central intake, two large symmetric outer vertical air ducts with black fins in place of stock fog housings, integrated narrow running lights, gloss black lower splitter with one thin red pinstripe. Retain the plate in an integrated mount. Keep the original headlights, upper grille and badge.',
     'Replace the visible rear bumper below the tail lights with matching body-colour RS corners, vertical dark vents and a sculpted black finned diffuser with slim red accent and integrated exhaust finishers. Fit low matching gloss black side skirts with thin red accents. No side widening, no added RS badges.');
   else if(look.kit===0)lines.push('Fit a subtle OEM GT kit with a gloss black front lower extension, slim side skirts and a rear valance with a small diffuser. Preserve factory bumper geometry.');
   else lines.push('Keep the original bumpers, grilles, skirts, exhaust and trim untouched.');
   if(look.rim!=null)lines.push('Replace every visible wheel design with matching sporty alloy wheels: '+rims[look.rim]+'. Match the hubs, exact elliptical perspective, tyre outer diameter, arch occlusion and steering angle. Include plausible recessed brakes, tyre sidewalls, dark cavities and reflected light.');
   else lines.push('Keep the photographed wheels and tyres intact.');
   if(look.spoiler!=null)lines.push(look.spoiler===0?
     'Fit one low-profile gloss black ducktail lip bonded flush along the trailing edge of the trunk lid, 25 mm tall, tapering to both ends. No uprights. Only show it where the trunk edge is visible.':
     'Fit one restrained gloss black sport wing on two short supports at the trunk lid trailing edge. Only show it where physically visible.');
   else lines.push('Leave trunk, spoiler and roof unchanged.');
   lines.push('Respect occlusion. Do not invent a view of hidden parts. Match ambient occlusion, panel gaps, contact shadows, depth inside grilles, metallic flake, camera grain and realistic material reflections. The result should look like a real professional installation photographed in the same moment.');
   return lines.join('\n')
 }
 let pending,serial=0;
 function receive(id,image,error){
   if(pending?.id!==id)return;
   const {resolve,reject}=pending;
   pending=null;
   if(error)return reject(Error(error));
   if(image&&!image.startsWith('data:image/jpeg;base64,/9j'))return reject(Error('Облако вернуло файл другого формата.'));
   resolve(image||null)
 }
 function cancel(reason=''){
   if(!pending)return;
   const {id}=pending;
   receive(id,'',reason);
   try{window.CloudEdit.cancel(id)}catch{}
 }
 function edit(photo,profile,look){
   return new Promise((resolve,reject)=>{
     if(!available()||pending)throw Error('Генерация пока недоступна.');
     const id=++serial;
     // Native timeout starts only after the user approves the charge.
     pending={id,resolve,reject};
     try{if(window.CloudEdit.start(id,photo.image,prompt(profile,photo.view,look)))return}catch{}
     receive(id,'','Не удалось запустить генерацию. Попробуйте позже.')
   })
 }
 window.CarCloud=Object.freeze({edit,available,receive,cancel})
})();
