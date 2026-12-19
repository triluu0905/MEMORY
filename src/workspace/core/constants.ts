/* ---------- constants ---------- */

var U={
 amt:['g','mg','µg','kg','L','mL','µL','mol','mmol','giọt'],
 conc:['M','mM','µM','% w/v','% v/v','g/L','mg/mL','ppm'],
 temp:['°C','K','°F'],
 time:['s','min','h','ngày'],
 pres:['atm','bar','kPa','Pa','mmHg'],
 mass:['g','mg','µg','kg','L','mL','µL']
};
var COND=[['pH','pH',null,'pH'],['temp','Nhiệt độ','temp','T'],['time','Thời gian','time','t'],['stir','Tốc độ khuấy','rpm','ω'],['hum','Độ ẩm','%','RH'],['pres','Áp suất','pres','P']];
var ATOM={H:1.008,He:4.0026,Li:6.94,Be:9.0122,B:10.81,C:12.011,N:14.007,O:15.999,F:18.998,Ne:20.180,Na:22.990,Mg:24.305,Al:26.982,Si:28.085,P:30.974,S:32.06,Cl:35.45,Ar:39.948,K:39.098,Ca:40.078,Ti:47.867,Cr:51.996,Mn:54.938,Fe:55.845,Co:58.933,Ni:58.693,Cu:63.546,Zn:65.38,Br:79.904,Rb:85.468,Sr:87.62,Ag:107.87,Sn:118.71,I:126.90,Ba:137.33,Pt:195.08,Au:196.97,Hg:200.59,Pb:207.2};

export { U, COND, ATOM };
