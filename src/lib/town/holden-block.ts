import type { Batch, Frame, Role } from './crafted-frontages';

/**
 * Holden Block, 267 to 283 Main St. Webster Historical Commission inventory
 * WEB.92 (1978) describes eight original stores flanking an arcade, arched
 * lights with lintels, oval rosettes, hood mouldings, raised keys and a
 * pediment on the larger central light. The district record describes a
 * three storey red brick building with cast stone trim. Keep the mapped
 * envelope. The lights span the two upper registers with a deep cross rail.
 * https://mhc-macris.net/Documents/WEB/PDFs/WEB_92.pdf
 *
 * The split of the present shops, shade cloth, joinery, relief and exact
 * upper bay count are interpretations. There is no tenant identification.
 */
const PALE = '#c9c2b0', DARK = '#34423f', GLASS = '#344c50', BRONZE = '#b3b1a0';
const CLARET = '#793e36';
const archCenter = 4;

export function holdenBays(width: number) {
  const centreWidth = width * .136;
  const pitch = (width - centreWidth) / 8;
  return Array.from({ length: 9 }, (_, i) => {
    const left = i <= archCenter ? i * pitch : (i - 1) * pitch + centreWidth;
    const span = i === archCenter ? centreWidth : pitch;
    const centre = left + span / 2;
    // Alternate the shop entrances around party piers. Leave the central
    // entrance on the exact axis of the fanlight, even on the sloping walk.
    const hinge = i % 2 === 0 ? 1 : -1;
    return { left, span, centre, hinge, entry: i === archCenter ? centre : centre + hinge * (span / 2 - .84) };
  });
}
type Bay = ReturnType<typeof holdenBays>[number];

function face(b: Batch, f: Frame, role: Role, colour: string, x: number, y: number, w: number, h: number, depth: number) {
  const l = x - w / 2, r = x + w / 2;
  b.polygon(f, role, [[l,y,depth],[r,y,depth],[r,y+h,depth],[l,y+h,depth]], colour);
}

/** One continuous pane behind each set of muntins keeps the room projection
 * stable. The inset returns also keep the hood solid from down the street. */
function hallLight(b: Batch, f: Frame, bay: Bay, sill: number, top: number, centre: boolean) {
  const x = bay.centre, radius = bay.span * (centre ? .36 : .32);
  const crown = top - (centre ? .76 : 1.00), rise = centre ? 1.27 : .96;
  const spring = crown - rise, steps = b.level === 2 ? 8 : 16;
  const arc = (i: number, offset: number, v: number) => {
    const a = Math.PI * i / steps;
    return [x + (radius + offset) * Math.cos(a), spring + (rise + offset) * Math.sin(a), v];
  };
  const glass = [[x-radius,sill,.295],[x+radius,sill,.295]];
  for (let i = 0; i <= steps; ++i) glass.push(arc(i, 0, .295));
  b.polygon(f, 'glass', glass, GLASS);
  const trim = centre ? .19 : .135;
  for (let i = 0; i < steps; ++i) {
    const j = i + 1;
    b.polygon(f, 'stone', [arc(i,0,.48),arc(i,trim,.48),arc(j,trim,.48),arc(j,0,.48)], PALE);
    b.polygon(f, 'trim', [arc(i,0,.297),arc(i,0,.48),arc(j,0,.48),arc(j,0,.297)], PALE);
    if (b.level < 2) {
      // The outward return closes the hood against the brickwork.
      b.polygon(f,'stone',[arc(i,trim,.48),arc(i,trim,.26),arc(j,trim,.26),arc(j,trim,.48)],PALE);
      if (!(i % 4) && i > 0) {
        const [u, h] = arc(i, 0, .33);
        b.polygon(f, 'trim', [[x-.023,spring,.33],[x+.023,spring,.33],[u+.023,h,.33],[u-.023,h,.33]], PALE);
      }
    }
  }
  const height = spring - sill;
  for (const side of [-1,1]) {
    const jamb = x + side * (radius + trim / 2);
    b.box(f, 'stone', jamb, sill + height / 2, .37, trim, height, .22, PALE);
    b.box(f, 'trim', jamb, spring, .405, trim + .18, .115, .31, PALE);
    b.box(f, 'trim', x + side * radius / 3, sill + height / 2, .34, .069, height, .085, PALE);
    if (b.level === 0) {
      const ornament = Array.from({ length: 8 }, (_, i) => {
        const a = i * Math.PI / 4;
        return [jamb + .098 * Math.cos(a), spring + .044 * Math.sin(a), .569];
      });
      b.polygon(f, 'metal', ornament, BRONZE);
    }
  }
  b.box(f, 'stone', x, sill-.074, .39, 2*radius+.56, .148, .28, PALE);
  b.box(f, 'trim', x, spring, .376, 2*radius, .134, .151, PALE);
  face(b, f, 'metal', DARK, x, sill + height * .52, radius*2, .049, .392);
  // Raised voussoir and the central pediment sit clear of the cornice.
  b.polygon(f, 'stone', [[x-.10,crown-.084,.503],[x+.10,crown-.084,.503],[x+.177,crown+.226,.56],[x-.177,crown+.226,.56]], PALE);
  b.box(f, 'stone', x, crown+.068, .438, .20, .28, .125, PALE);
  if (centre) {
    const y = spring + .10, w = radius * .54;
    b.polygon(f, 'stone', [[x-w,y,.488],[x+w,y,.488],[x,y+.405,.488]], PALE);
    b.polygon(f, 'metal', [[x-w+.22,y+.048,.5],[x+w-.22,y+.048,.5],[x,y+.31,.5]], DARK);
    b.box(f, 'trim', x, y-.035, .41, 2*w+.15, .086, .244, PALE);
  }
}

/** Inferred seasonal shade over a few of the displays. Close the underside,
 * cheeks and hem so it reads properly while walking in either direction. */
function shade(b: Batch, f: Frame, bay: Bay, head: number, cloth: string, striped: boolean) {
  const l = bay.left+.19, r = bay.left+bay.span-.19, rear = .35, lip = 1.13;
  const y = head - .335;
  const strips = striped && b.level < 2 ? 17 : 1;
  for (let i = 0; i < strips; ++i) {
    const a = l + (r-l)*i/strips, c = l + (r-l)*(i+1)/strips;
    const colour = i % 2 ? PALE : cloth;
    b.polygon(f, 'trim', [[a,y,lip],[c,y,lip],[c,head,rear],[a,head,rear]], colour);
    face(b, f, 'trim', colour, (a+c)/2, y-.112, c-a, .112, lip);
  }
  b.polygon(f,'trim',[[l,head-.014,rear],[r,head-.014,rear],[r,y-.014,lip],[l,y-.014,lip]],cloth);
  b.polygon(f,'trim',[[l,y,rear],[l,y,lip],[l,head,rear]],cloth);
  b.polygon(f,'trim',[[r,y,rear],[r,head,rear],[r,y,lip]],cloth);
  b.box(f, 'trim', bay.centre, y-.116, lip, r-l, .032, .052, PALE);
  b.box(f, 'metal', bay.centre, head, rear, r-l, .065, .18, DARK);
}

function shop(b: Batch, f: Frame, bay: Bay, i: number, grade: number, belt: number) {
  const { entry, hinge, left, span } = bay;
  const display = { ...f, paneStyle: 'display' } as Frame;
  const outside = left + span*.5 - hinge*(span*.5-.31);
  const inside = entry - hinge*.605, centre = (outside+inside)/2, w = Math.abs(outside-inside);
  const bottom = grade + (i % 3 === 0 ? .43 : .31);
  const head = belt - .235, doorHeight = Math.min(2.16, head - grade - .06);
  const wood = i < 2 ? CLARET : i === 5 || i === 6 ? '#292e2b' : PALE;
  // The pavement climbs nearly half a metre across the block. Set each
  // threshold from its own support and extend the stall riser below grade.
  face(b, f, 'trim', wood, centre, grade-.147, w+.1, bottom-grade+.15, .32);
  face(b, display, 'glass', GLASS, centre, bottom, w, head-bottom, .292);
  b.box(f, 'stone', centre, bottom-.052, .366, w+.119, .107, .197, PALE);
  for (const u of [outside, inside]) b.box(f,'trim',u,(head+bottom)/2,.364,.095,head-bottom,.164,wood);
  b.box(f, 'trim', centre, head-.294, .353, w, .079, .117, wood);
  b.box(f, 'trim', centre, head, .373, w+.1, .10, .16, wood);
  if (b.level < 2) {
    for (let j=1; j<4; ++j) face(b,f,'trim',wood,centre+w*(j/4-.5),head-.29,.044,.27,.347);
    if (i % 3 !== 1) face(b,f,'metal',DARK,centre,bottom,.042,head-bottom-.305,.36);
    face(b,f,'metal',BRONZE,centre,grade+.08,w-.16,.023,.347);
  }
  face(b, f, 'door', DARK, entry, grade-.06,.95,doorHeight+.06,.31);
  face(b, display, 'glass', GLASS, entry, grade+.28,.771,doorHeight-.40,.341);
  for (const side of [-1,1]) b.box(f,'trim',entry+side*.48,grade+doorHeight/2,.358,.08,doorHeight,.16,wood);
  b.box(f,'trim',entry,grade+doorHeight+.043,.361,1.04,.094,.17,wood);
  b.box(f,'metal',entry,grade+.018,.391,1.045,.058,.247,BRONZE);
  if (b.level < 2) {
    face(b,f,'metal',BRONZE,entry,grade+.046,.865,.135,.356);
    b.box(f,'metal',entry+hinge*.346,grade+1.05,.379,.037,.403,.083,BRONZE);
  }
  if (i===0 || i===1 || i===5 || i===7) shade(b,f,bay,belt+.038,i===7 ? '#292e2b' : wood,i===7);
}

/** The central arch is kept separate from the tenant fascias. */
export function holdenBlock(b: Batch, f: Frame, width: number, top: number, gradeAt: (u: number) => number) {
  const bays = holdenBays(width), belt = top-4.105;
  for (let i=0; i<bays.length; ++i) {
    const bay = bays[i];
    hallLight(b, f, bay, belt+.43, top, i === archCenter);
    if (i !== archCenter) {
      shop(b,f,bay,i,gradeAt(bay.entry),belt);
      b.box(f,'stone',bay.centre,belt+.104,.357,bay.span,.167,.188,PALE);
      // Pier continuing up into the spandrel between adjacent lights.
      const u = i < archCenter ? bay.left+.097 : bay.left+bay.span-.097;
      const base = gradeAt(u)-.091;
      b.box(f,'stone',u,base+(belt-base)/2,.351,.193,belt-base,.181,PALE);
      b.box(f,'stone',u,base+.294,.381,.271,.559,.235,PALE);
    }
  }
  for (const side of [-1,1]) {
    const x = width/2 + side * bays[archCenter].span/2;
    const base = gradeAt(x)-.1;
    b.box(f,'stone',x,(base+top-.485)/2,.364,.282,top-.485-base,.208,PALE);
    b.box(f,'stone',x,top-.51,.40,.42,.185,.275,PALE);
    b.box(f,'stone',x,base+.33,.392,.36,.645,.244,PALE);
    const flank = width/2 + side*1.739;
    face(b,f,'glass',GLASS,flank,base+.58,.908,belt-base-.81,.291);
    for (const dir of [-1,1]) b.box(f,'trim',flank+dir*.454,(base+.35+belt)/2,.36,.081,belt-base-.35,.16,PALE);
    b.box(f,'stone',flank,base+.51,.382,1.05,.15,.242,PALE);
    b.box(f,'trim',flank,belt-.237,.36,.98,.145,.16,PALE);
  }
}
