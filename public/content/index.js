import { maths } from './maths.js';
import { science } from './science.js';
import { year1 } from './year1.js';
import { vwo } from './vwo.js';
import { stretch } from './stretch.js';
import { isGraded } from '../js/models.js';

// Dutch school terms for each course: [English, Dutch].
const words = {
  negatives: [['negative number', 'negatief getal'], ['number line', 'getallenlijn'], ['power', 'macht'], ['square', 'kwadraat'], ['brackets', 'haakjes']],
  percent: [['fraction', 'breuk'], ['numerator', 'teller'], ['denominator', 'noemer'], ['discount', 'korting'], ['percentage', 'percentage']],
  shapes: [['angle', 'hoek'], ['obtuse angle', 'stompe hoek'], ['isosceles', 'gelijkbenig'], ['area', 'oppervlakte'], ['height', 'hoogte'], ['trapezium', 'trapezium']],
  patterns: [['formula in words', 'woordformule'], ['table', 'tabel'], ['graph', 'grafiek'], ['fixed amount', 'vast bedrag']],
  matter: [['solid', 'vast'], ['liquid', 'vloeibaar'], ['gas', 'gasvormig'], ['melting point', 'smeltpunt'], ['boiling point', 'kookpunt'], ['particle', 'deeltje'], ['conduct', 'geleiden']],
  equations: [['equation', 'vergelijking'], ['solve', 'oplossen'], ['balance method', 'balansmethode'], ['unknown', 'onbekende']],
  lines: [['linear formula', 'lineaire formule'], ['slope', 'richtingscoëfficiënt (hellingsgetal)'], ['starting value', 'startgetal'], ['intersection', 'snijpunt'], ['parallel', 'evenwijdig']],
  chance: [['chance', 'kans'], ['fair', 'eerlijk'], ['die', 'dobbelsteen'], ['heads / tails', 'kop / munt'], ['expect', 'verwachten']],
  triangles: [['Pythagoras’ theorem', 'stelling van Pythagoras'], ['right angle', 'rechte hoek'], ['short side', 'rechthoekszijde'], ['long side', 'schuine zijde'], ['square root', 'wortel']],
  brackets: [['expand brackets', 'haakjes wegwerken'], ['factorise', 'ontbinden in factoren'], ['quadratic equation', 'kwadratische vergelijking'], ['product', 'product'], ['sum', 'som']],
  parabolas: [['parabola', 'parabool'], ['vertex (top)', 'top'], ['opens up / down', 'dalparabool / bergparabool'], ['discriminant', 'discriminant'], ['abc formula', 'abc-formule']],
  trig: [['trigonometry', 'goniometrie'], ['opposite side', 'overstaande rechthoekszijde'], ['adjacent side', 'aanliggende rechthoekszijde'], ['long side', 'schuine zijde'], ['slope percentage', 'hellingspercentage']],
  motion: [['speed', 'snelheid'], ['acceleration', 'versnelling'], ['net force', 'nettokracht (resultante)'], ['friction', 'wrijving'], ['weight', 'gewicht'], ['mass', 'massa']],
  circuits: [['current', 'stroomsterkte'], ['voltage', 'spanning'], ['resistance', 'weerstand'], ['one loop (series)', 'serieschakeling'], ['branches (parallel)', 'parallelschakeling'], ['power', 'vermogen']],
  density: [['density', 'dichtheid'], ['float', 'drijven'], ['sink', 'zinken'], ['volume', 'volume'], ['displace', 'verplaatsen']],
  sound: [['vibration', 'trilling'], ['frequency', 'frequentie'], ['amplitude', 'amplitude'], ['period', 'trillingstijd'], ['wavelength', 'golflengte'], ['pitch', 'toonhoogte']],
  reactions: [['chemical reaction', 'chemische reactie'], ['reaction equation', 'reactievergelijking'], ['atom', 'atoom'], ['molecule', 'molecuul'], ['conservation of mass', 'wet van behoud van massa'], ['in excess', 'in overmaat']],
};

export const courses = [...year1, ...maths, ...vwo, ...science].map((c) => ({
  ...c,
  words: words[c.id],
  lessons: c.lessons.map((l) => {
    const extra = stretch[`${c.id}/${l.id}`];
    return extra ? { ...l, steps: [...l.steps, extra] } : l;
  }),
}));
export const byId = new Map(courses.map((c) => [c.id, c]));

// Course order per school level. To follow a school's own sequence, reorder these lists.
export const tracks = {
  mh1: {
    name: 'Brugklas mavo/havo', aheadName: 'year 2',
    now: ['negatives', 'percent', 'shapes', 'patterns', 'matter'],
    ahead: ['equations', 'density', 'triangles', 'circuits', 'motion'],
  },
  v2: {
    name: '2 vwo', aheadName: '3 vwo',
    now: ['equations', 'lines', 'motion', 'triangles', 'circuits', 'brackets', 'sound', 'density', 'chance'],
    ahead: ['parabolas', 'trig', 'reactions'],
  },
};

// A lesson is identified everywhere (URLs, database) as "course/lesson".
export const lessons = new Map(
  courses.flatMap((course) => course.lessons.map((l) => [`${course.id}/${l.id}`, { ...l, course, key: `${course.id}/${l.id}` }])),
);
export const findStep = (key, stepId) => lessons.get(key)?.steps.find((s) => s.id === stepId && isGraded(s));
