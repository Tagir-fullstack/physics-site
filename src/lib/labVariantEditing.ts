import { LABS } from '../data/labs.js'
import { electroVariant, electrodes, electrodeClearance, SHEET, type ElectroVariant, type Electrode } from './electrostatics.js'
import { clementVariant } from './clementDesormes.js'
import { capVariant,capVoltages } from './capacitance.js'
import { referenceVariant, createOberbeckVariant } from './oberbeckVariant.js'
export type EditableLab = typeof LABS[number]['id']
export type LabParameters = Record<string, unknown>
export const ATWOOD_DEFAULTS = { baseMass:.1135, ringMass:.0025, pulleyRadius:.033, pulleyInertia:.000127, frictionTorque:.033*(9.81*.005-(2*.565/3.51**2)*(2*.1135+.005+.000127/.033**2)), rings1:0, rings2:4, distance:1.5 }
export const COLLISION_DEFAULTS = { mass1:123.5, mass2:123.5, length:370, angle:10, restitution:.94, damping:.4 }
export function defaultLabParameters(lab:EditableLab, number:number, key:string):LabParameters {
  if(lab==='electrostatics')return electroVariant(number,key)
  if(lab==='clement-desormes')return clementVariant(number)
  if(lab==='capacitance')return {...capVariant(number),voltages:capVoltages(number)}
  if(lab==='oberbeck')return {...referenceVariant,radii:[...referenceVariant.radii]}
  return {...(lab==='atwood'?ATWOOD_DEFAULTS:COLLISION_DEFAULTS)}
}
export function generateLabParameters(lab:EditableLab,number:number):LabParameters {
  const pick=(min:number,max:number,scale=1)=>(Math.floor(Math.random()*(max-min+1))+min)/scale
  if(lab==='electrostatics')return electroVariant(number,crypto.randomUUID())
  if(lab==='oberbeck')return createOberbeckVariant()
  if(lab==='atwood'){const rings1=pick(0,8);return {baseMass:pick(900,1500,10000),ringMass:pick(20,40,10000),pulleyRadius:pick(250,400,10000),pulleyInertia:pick(80,200,1000000),frictionTorque:pick(20,60,1000000),rings1,rings2:rings1+pick(2,8),distance:pick(50,200,100)}}
  if(lab==='ball-collision')return {mass1:pick(70,220),mass2:pick(70,220),length:pick(300,700),angle:pick(5,25),restitution:pick(80,98,100),damping:pick(10,70,100)}
  const p=defaultLabParameters(lab,Math.floor(Math.random()*999999)+1,'')
  if('number'in p)p.number=number
  return p
}
export function validateLabParameters(lab:EditableLab,input:unknown,number:number):LabParameters {
  if(!input||typeof input!=='object'||Array.isArray(input))throw Error('Проверьте параметры установки.')
  const p=input as LabParameters,result:LabParameters={}
  const read=(key:string,min:number,max:number,integer=false)=>{const n=p[key];if(typeof n!=='number'||!Number.isFinite(n)||n<min||n>max||integer&&!Number.isInteger(n))throw Error(`Недопустимое значение: ${FIELD_LABELS[key]??key} (${min}–${max}).`);result[key]=n;return n}
  if(lab==='atwood'){read('baseMass',.01,.5);read('ringMass',.0001,.02);read('pulleyRadius',.01,.1);read('pulleyInertia',.000001,.01);read('frictionTorque',0,.001);read('rings1',0,20,true);read('rings2',0,20,true);read('distance',.2,2.5);return result}
  if(lab==='ball-collision'){read('mass1',1,500);read('mass2',1,500);read('length',100,1000);read('angle',1,30);read('restitution',.7,1);read('damping',.02,1.2);return result}
  if(lab==='oberbeck'){result.version=1;read('height',.1,1);read('base',.01,.3);read('small',.005,.2);read('large',.005,.3);if(!Array.isArray(p.radii)||p.radii.length!==2||p.radii.some(n=>typeof n!=='number'||!Number.isFinite(n)||n<.005||n>.05)||p.radii[0]>=p.radii[1])throw Error('Радиусы должны возрастать и находиться в пределах 0,005–0,05 м.');result.radii=[...p.radii];return result}
  result.number=number
  if(lab==='clement-desormes'){result.version=1;read('targetHead',100,300);read('ambientK',273,320);read('pressurePa',80000,110000);read('heatLeak',.005,.08);return result}
  if(lab==='capacitance'){result.version=1;const volts=p.voltages??capVoltages(number);if(!Array.isArray(volts)||volts.length!==5||volts.some((n,i)=>typeof n!=='number'||!Number.isFinite(n)||n<.1||n>2||i>0&&n<=volts[i-1]))throw Error('Введите пять возрастающих напряжений 0,1–2 В.');result.voltages=[...volts];read('reference',.01,1);const c1=read('c1',.05,1),c2=read('c2',.05,1),k=read('k',.1,5);if((c1+c2)*2/k>15)throw Error('При 2 В интегратор выходит за физический диапазон 15 В. Увеличьте коэффициент интегратора.');return result}
  const voltage=read('voltage',2,15),interval=read('interval',.5,5)
  if(interval>=voltage||voltage/interval>30)throw Error('Проверьте шаг потенциала.')
  if(!Array.isArray(p.conductors)||p.conductors.length<2||p.conductors.length>4)throw Error('Установите от 2 до 4 электродов.')
  const conductors=p.conductors.map((raw:unknown)=>{
    if(!raw||typeof raw!=='object')throw Error('Проверьте электроды.')
    const e=raw as Electrode
    if(!['disc','plate'].includes(e.shape)||![0,1].includes(e.potential)||['x','y','radius','length','angle'].some(k=>typeof e[k as keyof Electrode]!=='number'||!Number.isFinite(e[k as keyof Electrode])))throw Error('Проверьте форму и параметры электрода.')
    if(e.radius<4||e.radius>25||e.length<10||e.length>140||e.angle<0||e.angle>=180)throw Error('Радиус: 4–25 мм, длина: 10–140 мм, угол: 0–179°.')
    const a=e.angle*Math.PI/180,hx=e.shape==='disc'?e.radius:Math.abs(Math.cos(a))*e.length/2+Math.abs(Math.sin(a))*3,hy=e.shape==='disc'?e.radius:Math.abs(Math.sin(a))*e.length/2+Math.abs(Math.cos(a))*3
    if(e.x-hx<6||e.x+hx>SHEET.width-6||e.y-hy<6||e.y+hy>SHEET.height-6)throw Error('Электрод выходит за рабочее поле.')
    return {x:e.x,y:e.y,potential:e.potential,shape:e.shape,radius:e.radius,length:e.length,angle:e.angle}
  })
  if(!conductors.some(e=>e.potential===0)||!conductors.some(e=>e.potential===1))throw Error('Нужны электроды 0 В и +U.')
  if(conductors.some((e,i)=>conductors.slice(i+1).some(b=>electrodeClearance(e,b)<10)))throw Error('Между электродами оставьте не менее 10 мм.')
  const base=electroVariant(number,'editor')
  return {...base,...result,revision:3,layout:'random',conductors,geometry:conductors.every(e=>e.shape==='disc')?'discs':conductors.every(e=>e.shape==='plate')?'plates':'disc-plate',gap:Math.hypot(conductors[0].x-conductors[1].x,conductors[0].y-conductors[1].y),radius:conductors[0].radius,length:conductors[0].length}
}
export function editableElectro(v:ElectroVariant){return {...v,revision:3,conductors:electrodes(v)}}
export const FIELD_LABELS:Record<string,string>={baseMass:'Масса груза, кг',ringMass:'Масса кольца, кг',pulleyRadius:'Радиус блока, м',pulleyInertia:'Инерция блока, кг·м²',frictionTorque:'Момент трения, Н·м',rings1:'Колец слева',rings2:'Колец справа',distance:'Путь, м',mass1:'Масса первого шара, г',mass2:'Масса второго шара, г',length:'Длина, мм',angle:'Угол, °',restitution:'Коэффициент восстановления',damping:'Затухание',height:'Высота, м',base:'Масса платформы, кг',small:'Малая добавка, кг',large:'Большая добавка, кг',targetHead:'Начальный напор, мм',ambientK:'Температура, К',pressurePa:'Давление, Па',heatLeak:'Теплообмен, с⁻¹',reference:'Эталонная ёмкость, мкФ',c1:'Ёмкость Cₓ₁, мкФ',c2:'Ёмкость Cₓ₂, мкФ',k:'Коэффициент интегратора, мкФ',voltage:'Напряжение, В',interval:'Шаг потенциала, В'}
