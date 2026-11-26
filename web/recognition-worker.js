/* Quantized classifiers run in a worker so the camera and scrolling keep their own thread. */
let runtime;
const models = new Map();
const root = new URL('./vendor/', self.location.href);
const path = name => new URL(name, root).href;

const flowers = [
  '粉花月见草','拖鞋兰','风铃草','香豌豆','金盏菊','卷丹百合','蝴蝶兰','鹤望兰','乌头','蓝刺头','金鱼草','款冬','帝王花','刺蓟','黄菖蒲','金莲花','紫锥菊','六出花','桔梗','马蹄莲',
  '嘉兰','松虫草','贝母','红姜花','葡萄风信子','虞美人','青葙','无茎龙胆','朝鲜蓟','须苞石竹','康乃馨','宿根福禄考','黑种草','波斯菊','高山刺芹','红唇卡特兰','南非寿菊','大星芹','姜荷花','铁筷子',
  '非洲菊','水仙','唐菖蒲','一品红','深蓝洋桔梗','桂竹香','万寿菊','毛茛','牛眼菊','蒲公英','矮牵牛','三色堇','报春花','向日葵','天竺葵','大丽花','山桃草','老鹳草','橙花大丽花','双色大丽花',
  '舞花姜','秋牡丹','黑心菊','银叶旋花','花菱草','蓝目菊','番红花','德国鸢尾','银莲花','树罂粟','勋章菊','杜鹃','睡莲','蔷薇属','曼陀罗','牵牛花','西番莲','荷花','油点草','红掌',
  '鸡蛋花','铁线莲','木槿属','耧斗菜','沙漠玫瑰','树锦葵','木兰','仙客来','西洋菜','美人蕉','朱顶红','美国薄荷','球状铁兰','毛地黄','三角梅','山茶花','锦葵','翠芦莉','凤梨属','天人菊','凌霄','射干'
];
const names = new Map([
  ['Viola tricolor','三色堇'], ['Ginkgo biloba','银杏树'], ['Helianthus annuus','向日葵'], ['Taraxacum officinale','蒲公英'],
  ['Camellia japonica','山茶花'], ['Camellia sasanqua','茶梅'], ['Hydrangea macrophylla','绣球'], ['Hibiscus rosa-sinensis','朱槿'],
  ['Magnolia grandiflora','广玉兰'], ['Plumeria rubra','鸡蛋花'], ['Prunus persica','桃'], ['Acer palmatum','鸡爪槭'],
  ['Lagerstroemia indica','紫薇'], ['Ligustrum lucidum','女贞'], ['Ficus benjamina','垂叶榕'], ['Lantana camara','马缨丹'],
  ['Passer montanus','麻雀'], ['Passer domesticus','家麻雀'], ['Pycnonotus sinensis','白头鹎'],
  ['Pica pica','喜鹊'], ['Garrulax canorus','画眉'], ['Streptopelia chinensis','珠颈斑鸠'], ['Corvus corone','小嘴乌鸦'],
  ['Turdus merula','乌鸫'], ['Ardea alba','大白鹭'], ['Egretta garzetta','白鹭'], ['Alcedo atthis','普通翠鸟'],
  ['Apis mellifera','西方蜜蜂'], ['Apis cerana','中华蜜蜂'], ['Harmonia axyridis','异色瓢虫'],
  ['Coccinella septempunctata','七星瓢虫'], ['Pieris rapae','菜粉蝶'], ['Danaus plexippus','帝王蝶']
]);
const treeGenus = /^(Abies|Acer|Ailanthus|Betula|Broussonetia|Cedrus|Celtis|Cinnamomum|Cupressus|Eucalyptus|Fagus|Ginkgo|Lagerstroemia|Magnolia|Metasequoia|Picea|Pinus|Platanus|Populus|Pterocarya|Quercus|Salix|Taxodium|Tilia|Ulmus|Zelkova)\b/;
const flowerSignals = new Set([738, 883, 984, 985, 986, 989]);
const coarseNames = { 300: '虎甲', 301: '瓢虫', 303: '天牛', 309: '蜂类', 310: '蚂蚁', 312: '蟋蟀',
  314: '蟑螂', 315: '螳螂', 316: '蝉', 319: '蜻蜓', 320: '豆娘', 323: '蝶类', 324: '蝶类', 325: '蝶类' };

async function initialize() {
  importScripts(path('tf.min.js'), path('tflite/tf-tflite.min.js'));
  await tf.setBackend('cpu');
  tflite.setWasmPath(path('tflite/wasm/'));
}
async function getModel(kind) {
  runtime ??= initialize();
  await runtime;
  if (!models.has(kind)) {
    const type = kind === 'flowers' ? 'flowers/model' : 'nature/' + kind;
    const wantsLabels = kind !== 'general' && kind !== 'flowers';
    const labels = wantsLabels ? fetch(path(type + '.txt')).then(response => {
      if (!response.ok) throw new Error('识别标签暂未加载');
      return response.text();
    }).then(raw => raw.trim().split(/\r?\n/)) : [];
    const load = Promise.all([tflite.loadTFLiteModel(path(type + '.tflite'), { numThreads: 1 }), labels]);
    models.set(kind, load);
    load.catch(() => models.delete(kind));
  }
  return models.get(kind);
}

async function infer(canvas, kind) {
  const [model, labels] = await getModel(kind);
  const floral = kind === 'flowers';
  const scores = tf.tidy(() => {
    const rgb = tf.browser.fromPixels(canvas);
    const input = floral ? rgb.toFloat().div(255).expandDims() : rgb.expandDims();
    const output = model.predict(input);
    const tensor = Array.isArray(output) ? output[0] : output;
    return Array.from(tensor.dataSync(), (value, index) => ({ index, prob: floral ? value : value / 256 }))
      .sort((a, b) => b.prob - a.prob).slice(0, kind === 'general' ? 22 : 6);
  });
  return { labels, scores };
}
async function tryInfer(canvas, kind) {
  try { return await infer(canvas, kind); }
  catch (error) { console.warn(kind, error.message); return { scores: [], labels: [] }; }
}

function broad(scores) {
  const flags = { cat: 0, dog: 0, bird: 0, insect: 0, flower: 0 };
  let insectIndex = 0;
  let insectMax = 0;
  for (const { index, prob } of scores) {
    const i = index - 1;
    if (i >= 151 && i <= 268) flags.dog += prob;
    else if (i >= 281 && i <= 285) flags.cat += prob;
    else if ((i >= 7 && i <= 24) || (i >= 80 && i <= 100) || (i >= 127 && i <= 146)) flags.bird += prob;
    else if (i >= 300 && i <= 326) {
      flags.insect += prob;
      if (prob > insectMax) { insectIndex = i; insectMax = prob; }
    } else if (flowerSignals.has(i)) flags.flower += prob;
  }
  return { ...flags, insectIndex };
}

function fromLabels(result, category, minimum = .055) {
  return result.scores.filter(score => score.prob >= minimum && result.labels[score.index] !== 'background')
    .slice(0, 3).map(({ index, prob }) => {
      const raw = result.labels[index] || '';
      const scientific = raw.split(' (')[0];
      const name = names.get(scientific) || scientific.replace(/\\x[dD]7/g, '×');
      return { name, category: category === 'flowers' && treeGenus.test(scientific) ? 'trees' : category,
        prob, caution: !names.has(scientific) };
    }).filter(item => item.name);
}

async function analyzeCanvas(canvas) {
  const base = await tryInfer(canvas, 'general');
  const flags = broad(base.scores);
  if (flags.cat >= .44 || flags.dog >= .44) {
    return [{ name: flags.cat > flags.dog ? '猫' : '狗', category: 'pets', prob: Math.max(flags.cat, flags.dog) }];
  }
  if (flags.bird >= .43) {
    const result = await tryInfer(canvas, 'bird');
    const matches = fromLabels(result, 'birds');
    if (matches[0]?.prob >= .48 && result.labels[result.scores[0].index] !== 'background') return matches;
    return [{ name: '鸟类', category: 'birds', prob: flags.bird, categoryOnly: true }];
  }
  if (flags.insect >= .56 && flags.flower < .2) {
    const result = await tryInfer(canvas, 'insect');
    const matches = fromLabels(result, 'birds');
    if (matches[0]?.prob >= .60 && result.labels[result.scores[0].index] !== 'background') return matches;
    return [{ name: coarseNames[flags.insectIndex] || '昆虫', category: 'birds', prob: flags.insect, caution: true }];
  }
  const plant = await tryInfer(canvas, 'plant');
  const plantMatches = fromLabels(plant, 'flowers');
  const flora = plantMatches[0];
  const isPlant = flora?.prob >= .74 && plant.labels[plant.scores[0].index] !== 'background';
  if (isPlant) return plantMatches;

  // Flower-only models may be overconfident outside their label set.
  // Run the narrow model when there is supporting evidence from the general model.
  if (flags.flower >= .21) {
    const oxford = await tryInfer(canvas, 'flowers');
    if (oxford.scores[0]?.prob >= .90) {
      return oxford.scores.filter(({ prob }, index) => index === 0 || prob >= .01).slice(0, 3)
        .map(({ prob, index }) => ({ name: flowers[index], category: 'flowers', prob, caution: true })).filter(item => item.name);
    }
    return [{ name: '可能是花草', category: 'flowers', prob: flags.flower, categoryOnly: true }];
  }
  if (flora?.prob >= .57 && plant.labels[plant.scores[0].index] !== 'background' && names.has(plant.labels[plant.scores[0].index].split(' (')[0])) {
    return plantMatches.map(item => ({ ...item, caution: true }));
  }
  return [];
}

async function analyze(blob) {
  const img = await createImageBitmap(blob);
  try {
    const canvas = new OffscreenCanvas(224, 224);
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0, 224, 224);
    const first = await analyzeCanvas(canvas);
    if (!first[0]?.categoryOnly || Math.min(img.width, img.height) < 280 ||
        !['flowers', 'birds'].includes(first[0].category)) return first;

    const side = Math.round(Math.min(img.width, img.height) * .76);
    ctx.drawImage(img, (img.width - side) / 2, (img.height - side) / 2, side, side, 0, 0, 224, 224);
    const closer = await analyzeCanvas(canvas);
    const candidate = closer[0];
    if (candidate?.category === first[0].category && !candidate.categoryOnly &&
        !candidate.caution && candidate.prob >= .82) return closer.map(item => ({ ...item, caution: true }));
    return first;
  } finally {
    img.close();
  }
}

let queue = Promise.resolve();
self.onmessage = event => {
  const { id, blob } = event.data;
  queue = queue.then(async () => {
    try { self.postMessage({ id, candidates: await analyze(blob) }); }
    catch (error) { self.postMessage({ id, error: error.message || '模型暂时无法识别' }); }
  });
};

