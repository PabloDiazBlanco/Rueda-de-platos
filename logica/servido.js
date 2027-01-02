// ---------- El plato servido (lógica) ----------
// Módulo de lógica pura (sin JSX, sin React) de la comida servida que enseña el menú: qué dibujo lleva cada alimento, de qué tamaño y en
// qué sitio del plato. ui/servido/ solo pinta lo que esto decide, así que se puede probar sin dibujar nada (validacion/servido-pruebas.js).
//
// Es otra cosa que los dibujos de la despensa (logica/nevera.js): allí un alimento sale como se guarda (el paquete de arroz, la bandeja de
// pollo) y aquí como se come (el arroz en un montón, el pollo a la plancha). Decidido por Pablo: cada alimento se dibuja por separado, la
// app los junta en el plato y **el tamaño cambia con los gramos** (200 g de arroz se ven más que 60 g); guisos en plato hondo, yogur en
// bol, café en taza; sin imágenes de IA.
//
// Las medidas son unidades del dibujo: un plato de 200 × 200 con el centro en (0, 0), que es como lo pinta ui/servido/plato-servido.jsx.
import { getFood } from "macros";
import { mealComponents } from "comida-calculo";
import { lineasComida } from "comida-real";
import { normalizar } from "nevera";

// ---------- Las piezas ----------
// Cada forma de servir algo. Cuántos alimentos usan la misma da igual: el arroz blanco y el basmati son el mismo montón.
//   rol      en qué sitio del plato va (ORDEN_DE_ROL): proteina, hidrato, verdura, otro. Y los que no ocupan sitio: `encima` (el aceite, el
//            queso rallado: se pintan sobre lo demás), `cuchara` (lo que llena un bol: el yogur, la leche con cereales) y `bebida`.
//   g, r     los gramos de una ración corriente y el radio con que se dibujan. Son los del cuestionario de alta (en crudo, como los
//            cuenta el menú) o los de su carpeta: por eso 80 g de arroz y 250 g de patata ocupan lo mismo en el plato, como de verdad.
//   largo    lo que se alarga a cada lado lo que no es redondo (un filete): el radio es entonces su media altura.
//   unidad   gramos de una unidad, en lo que se cuenta (huevos, rebanadas), y `max`, cuántas se llegan a dibujar.
//   enBol    puede ir dentro del bol, con el yogur. pideBol: lo lleva aunque no haya yogur (unos cereales solos).
//   hondo    es de cuchara, para un plato hondo. enCuenco: en un plato llano va en su cuenquito (una salsa).
const P = (rol, g, r, mas = {}) => ({ rol, g, r, largo: 0, unidad: null, max: 1, ...mas });
const contado = (unidad, max) => ({ unidad, max });
const DULCE = { enBol: true };

export const PIEZAS = {
  // Carne, pescado y huevos
  pollo: P("proteina", 150, 22, { largo: 23, ...contado(32, 7) }),
  filete: P("proteina", 150, 25, { largo: 16 }),
  hamburguesa: P("proteina", 120, 25, contado(120, 3)),
  hamburguesaClara: P("proteina", 120, 25, contado(120, 3)),
  picada: P("proteina", 150, 28),
  picadaClara: P("proteina", 150, 28),
  salmon: P("proteina", 150, 23, { largo: 27 }),
  pescado: P("proteina", 150, 23, { largo: 27 }),
  atun: P("proteina", 100, 25),
  sardinas: P("proteina", 90, 20, { largo: 18, ...contado(30, 5) }),
  gambas: P("proteina", 150, 28, contado(20, 9)),
  huevo: P("proteina", 120, 30, contado(60, 5)),
  tortilla: P("proteina", 150, 27, { largo: 8 }),
  salchicha: P("proteina", 100, 19, { largo: 16, ...contado(40, 4) }),
  tofu: P("proteina", 150, 27),
  // Embutido y queso
  fiambre: P("otro", 40, 20, { largo: 9, ...contado(15, 5) }),
  jamon: P("otro", 40, 20, { largo: 9, ...contado(15, 5) }),
  embutido: P("otro", 30, 19, contado(5, 8)),
  queso: P("otro", 40, 19, contado(15, 4)),
  quesoRallado: P("encima", 30, 26),
  // Hidratos y legumbres
  arroz: P("hidrato", 80, 34),
  granoDorado: P("hidrato", 80, 33),
  pasta: P("hidrato", 80, 34),
  espaguetis: P("hidrato", 80, 33),
  gnocchi: P("hidrato", 200, 34),
  patata: P("hidrato", 250, 35),
  boniato: P("hidrato", 250, 35),
  patatasFritas: P("hidrato", 150, 32),
  garbanzos: P("hidrato", 150, 32, { hondo: true, solo: true }),
  alubias: P("hidrato", 150, 32, { hondo: true }),
  lentejas: P("hidrato", 150, 33, { hondo: true }),
  // Pan y cereales
  tostada: P("hidrato", 60, 27, { largo: 13, ...contado(30, 4) }),
  bollo: P("hidrato", 60, 28, contado(60, 2)),
  barra: P("hidrato", 60, 23, { largo: 12, ...contado(20, 5) }),
  tortitas: P("hidrato", 40, 28, contado(20, 3)),
  cereales: P("hidrato", 40, 31, { ...DULCE, pideBol: true }),
  cerealesClaros: P("hidrato", 40, 31, { ...DULCE, pideBol: true }),
  // Verduras
  ensalada: P("verdura", 150, 34),
  espinacas: P("verdura", 150, 32),
  tomate: P("verdura", 150, 30, contado(25, 7)),
  pimiento: P("verdura", 100, 27),
  cebolla: P("verdura", 100, 26),
  zanahoria: P("verdura", 100, 26, contado(14, 9)),
  calabacin: P("verdura", 150, 29, contado(22, 9)),
  brocoli: P("verdura", 150, 31),
  judiasVerdes: P("verdura", 150, 30),
  esparragos: P("verdura", 100, 20, { largo: 17, ...contado(20, 7) }),
  setas: P("verdura", 100, 27, contado(16, 8)),
  guisantes: P("verdura", 100, 27),
  maiz: P("verdura", 60, 23),
  verduras: P("verdura", 150, 32),
  aguacate: P("verdura", 80, 24, contado(70, 3)),
  pure: P("verdura", 200, 33, { hondo: true, solo: true, crema: true }),
  pureClaro: P("hidrato", 200, 34),
  sopa: P("verdura", 250, 33, { hondo: true, crema: true, enCuenco: true }),
  gazpacho: P("verdura", 250, 33, { hondo: true, crema: true, enCuenco: true }),
  // Fruta
  manzana: P("verdura", 150, 27, { ...DULCE, ...contado(25, 8) }),
  pera: P("verdura", 150, 27, { ...DULCE, ...contado(25, 8) }),
  platano: P("verdura", 120, 27, { ...DULCE, ...contado(15, 9) }),
  naranja: P("verdura", 150, 28, { ...DULCE, ...contado(30, 7) }),
  kiwi: P("verdura", 120, 26, { ...DULCE, ...contado(20, 7) }),
  fresas: P("verdura", 150, 28, { ...DULCE, ...contado(20, 9) }),
  uvas: P("verdura", 150, 27, DULCE),
  arandanos: P("verdura", 80, 23, DULCE),
  sandia: P("verdura", 200, 30, DULCE),
  melon: P("verdura", 200, 30, DULCE),
  fruta: P("verdura", 150, 29, DULCE),
  // Lácteos y lo que se bebe
  yogur: P("cuchara", 125, 24, { ...DULCE, enCuenco: true }),
  cottage: P("cuchara", 125, 24, DULCE),
  leche: P("bebida", 200, 27, { ...DULCE, conCereales: true }),
  cafe: P("bebida", 200, 27),
  infusion: P("bebida", 200, 27),
  zumo: P("bebida", 200, 27),
  agua: P("bebida", 200, 27),
  cerveza: P("bebida", 250, 27),
  vino: P("bebida", 150, 25),
  // Grasas, frutos secos y picoteo
  aceite: P("encima", 10, 50, DULCE),
  semillas: P("encima", 10, 30, DULCE),
  polvo: P("encima", 15, 30, DULCE),
  mantequilla: P("otro", 10, 11),
  anacardos: P("otro", 30, 20, DULCE),
  pistachos: P("otro", 30, 20, DULCE),
  frutosSecos: P("otro", 30, 20, DULCE),
  aceitunas: P("otro", 30, 18),
  chocolate: P("otro", 20, 18, { ...DULCE, ...contado(10, 6) }),
  galletas: P("otro", 30, 23, { ...DULCE, ...contado(10, 5) }),
  nachos: P("otro", 30, 26),
  guacamole: P("otro", 50, 19, { enCuenco: true }),
  hummus: P("otro", 50, 19, { enCuenco: true }),
  salsa: P("otro", 30, 16, { enCuenco: true }),
  salsaClara: P("otro", 20, 15, { enCuenco: true }),
  miel: P("otro", 20, 15, { ...DULCE, enCuenco: true }),
  mermelada: P("otro", 20, 15, { ...DULCE, enCuenco: true }),
  cremaDeCacahuete: P("otro", 20, 15, { ...DULCE, enCuenco: true }),
  // Lo que no se sabe qué es
  generico: P("otro", 100, 27),
};

// ---------- Qué pieza es cada alimento ----------
// Los 43 del catálogo base, por su id (que no cambia nunca).
export const PIEZA_DE_LA_SEMILLA = {
  f_pechuga_pollo: "pollo", f_hamb_pollo: "hamburguesaClara", f_picada_pollo: "picadaClara", f_picada_mixta: "picada", f_hamb_mixta: "hamburguesa",
  f_salmon: "salmon", f_merluza: "pescado", f_atun: "atun", f_sardinas: "sardinas", f_huevo: "huevo",
  f_pavo: "fiambre", f_jamon: "jamon", f_lomo: "embutido",
  f_pasta: "pasta", f_arroz_basmati: "arroz", f_patata: "patata", f_gnocchi: "gnocchi", f_garbanzos_cocidos: "garbanzos",
  f_pan_molde: "tostada", f_pan_brioche: "bollo", f_cereales_cacao: "cereales",
  f_ensalada: "ensalada", f_tomate: "tomate", f_pimiento: "pimiento", f_cebolla: "cebolla", f_pure_verduras: "pure",
  f_manzana: "manzana", f_platano: "platano", f_naranja: "naranja", f_pera: "pera", f_fresas: "fresas", f_uvas: "uvas",
  f_queso_cottage: "cottage", f_yogur_prot: "yogur", f_mozzarella: "quesoRallado", f_cafe_leche: "cafe",
  f_aove: "aceite", f_anacardos: "anacardos", f_pistachos: "pistachos", f_cacahuete_polvo: "polvo",
  f_choco85: "chocolate", f_nachos: "nachos", f_guacamole: "guacamole",
};

// Los que añade la gente, por el nombre: palabras enteras, en los cinco idiomas. La regla, en orden (`porElNombre`, abajo):
//   1. Se mira solo lo de **antes de la preposición** («Atún en agua», «Lentejas con chorizo», «Solomillo al vino»): lo de detrás es con qué
//      va. Salvo las expresiones que la llevan dentro («Arroz con leche», «Proteína en polvo»), que se miran enteras.
//   2. Ahí, primero lo que dice **qué es** (QUE_ES: «zumo», «pan», «hamburguesa») y solo si no hay nada de eso, de qué está hecho
//      (INGREDIENTES). Así un «Orange juice» es un zumo y no una naranja, aunque la naranja vaya delante.
//   3. Dentro de cada lista gana lo que antes sale («Ensalada de pasta» es una ensalada) y, si empiezan en el mismo sitio, lo más largo
//      («patatas fritas», y no «patatas»).
//   4. Si antes de la preposición no hay nada conocido, lo mismo con el nombre entero.
// Las palabras van sin tildes y con la ñ como n, que es como las deja `normalizar`, y en singular: los plurales los pone `conPlural`. Las del
// euskera van aparte (la tercera columna), porque terminan de otra forma y en las demás lenguas alargarían palabras que no son.
const QUE_ES = [
  ["zumo", "zumo|jugo|juice|suc|zume|smoothie|orange juice|refresco|cola(?!s? de )|soda|limonada", "zuku|freskagarri"],
  ["leche", "leche|bebida de (?:soja|avena|almendra|arroz|coco)|beguda de (?:soja|civada|ametlla)|llet|leite|batido|batut|kefir|horchata|(?:oat|almond|soy|coconut) milk", "esne"],
  ["cafe", "cafe|cafe con leche|cafe con leite|cafe amb llet|coffee|cappuccino|capuchino|cortado|latte", "kafe|kafesne"],
  ["infusion", "te|te verde|te negro|infusion|tea|infusio|manzanilla|matcha", "infusio"],
  ["agua", "agua|water|aigua|auga", "ur"],
  ["cerveza", "cerveza|beer|cervesa", "garagardo"],
  ["vino", "vino|wine|vi negre|vi blanc", "ardo"],
  ["cottage", "cottage|queso cottage|queso fresco batido|requeson|mato|formatge fresc batut|cuajada", "gaztanbera"],
  ["quesoRallado", "queso rallado|mozzarella rallada|parmesano|grated cheese|formatge ratllat|queixo relado", "gazta birrindu"],
  ["yogur", "yogur|yogurt|iogurt|iogur|skyr|quark|natillas|flan|pudin|pudding|arroz con leche|arroz con leite|arros amb llet|rice pudding|helado|gelat|xeado|ice cream", "jogurt|izozki|natila"],
  ["queso", "queso|cheese|formatge|queixo|mozzarella|burrata|feta|cheddar", "gazta"],
  ["hamburguesa", "hamburguesa|burger|hamburger", "hanburgesa"],
  ["picada", "carne picada|picada|carn picada|minced meat|ground beef|mince|albondiga|mandonguilla|meatball", "haragi xehatu|albondiga"],
  ["salchicha", "salchicha|frankfurt|salsitxa|botifarra|sausage", "saltxitxa"],
  ["fiambre", "fiambre|jamon (?:york|cocido|dulce)|pernil dolc|mortadela|pechuga de pavo fiambre|cooked ham", "urdaiazpiko egosi"],
  ["jamon", "jamon|pernil|xamon|ham|cecina|bacon|beicon|panceta", "urdaiazpiko|hirugihar"],
  ["embutido", "lomo embuchado|llom embotit|chorizo|xorico|salchichon|fuet|longaniza|sobrasada|salami|morcilla|pepperoni", "txorizo|saltxitxoi"],
  ["tortilla", "tortilla|truita|troita|omelette|omelet", "tortilla"],
  ["tortitas", "tortitas?|tortitas de (?:arroz|maiz)|coqueta d.?arros|rice cake|pancake|crepe|wrap|fajita|tortilla de (?:trigo|maiz|harina)|tortilla wrap|pan pita|pan de pita|pita"],
  ["bollo", "pan de hamburguesa|pan hamburguesa|hamburger bun|burger bun|brioche|bollo|panecillo|croissant|cruasan|magdalena|muffin|bagel|ensaimada"],
  ["barra", "barra de pan|baguette|chapata|ciabatta|pan de pueblo|pa de pages|pan rustico|picos"],
  ["tostada", "pan|pan de molde|pan integral|bread|toast|tostada|torrada|biscote|pa|pa de motlle", "ogi"],
  ["pureClaro", "pure de patata|pure de patatas|mashed potato|pure de pataca", "patata pure"],
  ["pure", "pure|crema de (?:calabacin|calabaza|verduras?|zanahoria|puerro)|crema de (?:carbasso|carbassa|verdures)|purea", "pure"],
  ["sopa", "sopa|caldo|soup|brou|broth|consome", "zopa|salda"],
  ["gazpacho", "gazpacho|salmorejo|gaspatxo", "gazpatxo"],
  ["salsa", "salsa|tomate frito|ketchup|salsa de tomate|tomate triturado|sauce", "saltsa|tomate frijitu"],
  ["salsaClara", "mayonesa|mahonesa|maionesa|mayonnaise|alioli|allioli|mostaza|mostassa|nata|queso crema|queso de untar|cream cheese", "maionesa|ziape|esnegain"],
  ["miel", "miel|mel|honey|sirope|syrup|dulce de leche", "ezti"],
  ["mermelada", "mermelada|melmelada|marmelada|confitura|jam", "marmelada"],
  ["cremaDeCacahuete", "(?:crema|mantequilla|mantega|manteiga) de (?:cacahuete|cacauet|almendras?|avellanas?)|peanut butter|almond butter|nocilla|nutella|tahini"],
  ["hummus", "hummus"],
  ["guacamole", "guacamole"],
  ["cereales", "cereales de (?:chocolate|cacao)|cereals de xocolata|chocolate cereal|choco krispies", "txokolatezko zereal"],
  ["cerealesClaros", "cereal|corn ?flakes|muesli|granola|avena|copos de (?:avena|maiz|trigo)|harina de avena|porridge|oat|oatmeal|civada|avea", "zereal|olo"],
  ["chocolate", "chocolate|xocolata|onza de chocolate", "txokolate"],
  ["galletas", "galleta|galeta|cookie|biscuit|barrita|bizcocho|pastel|tarta|cake", "gaileta"],
  ["polvo", "cola ?cao|nesquik|proteina en polvo|proteina en pols|whey|cacao en polvo|cacau en pols|cacao puro|cocoa powder|protein powder|canela|(?:cacahuete|cacauet) en (?:polvo|pols)"],
  ["ensalada", "ensalada|salad|amanida", "entsalada"],
  ["aceite", "olive oil", "oliba[- ]?olio"],
  // «Tostadas» es aquí cómo están las almendras, y no unas tostadas.
  ["frutosSecos", "(?:almendras?|avellanas?|nueces|castanas?) tostadas|(?:ametlles|avellanes) torrades|(?:amendoas|abelas) torradas"],
  ["semillas", "(?:semillas|pipas) tostadas"],
  ["patatasFritas", "patatas fritas|patates fregides|patacas fritidas|patacas fritas|french fries|chips", "patata frijitu"],
  ["nachos", "nachos|doritos|totopos|snack"],
];

const INGREDIENTES = [
  ["pollo", "pollo|pechuga|pavo|chicken|turkey|pollastre|gall dindi|polo|contramuslo|muslo|conejo", "oilasko|indioilar|untxi"],
  ["filete", "ternera|cerdo|cordero|filete|solomillo|entrecot|beef|pork|steak|vedella|porc|tenreira|lomo de cerdo|cinta de lomo|secreto|buey|seitan|lamb|bistec|carne", "txerri|txerriki|txekor|txahal|haragi|xerra"],
  ["salmon", "salmon|salmo|trucha|truita de riu", "izokin|amuarrain"],
  ["pescado", "merluza|pescada|pescado|bacalao|bacalla|lluc|dorada|lubina|rape|lenguado|emperador|pez espada|panga|fish|cod|hake|peix|peixe|tilapia", "arrain|legatz|bakailao"],
  ["atun", "atun|tuna|tonyina|bonito|ventresca|caballa", "hegaluze|atun"],
  ["sardinas", "sardina|sardine|boqueron|anchoa|anxova", "sardina|antxoa"],
  ["gambas", "gamba|langostino|camaron|shrimp|prawn|llagosti|calamar|sepia|pulpo|polbo|mejillon|mexillon|musclo|marisco|almeja", "ganba|otarrainxka|txipiroi|olagarro|muskuilu"],
  ["huevo", "huevo|egg|ou|ovo|clara de huevo|claras", "arrautza"],
  ["tofu", "tofu|tempeh|soja texturizada|heura"],
  ["espaguetis", "espagueti|espaguetis|spaghetti|tallarin|tallarines|fideo|fideu|noodle|linguine|espagueti integral|ramen", "espageti|fideo"],
  ["pasta", "pasta|mac|macarron|macarrones|macarro|macarrons|espiral|espirales|penne|lasana|ravioli|tortellini", "makarroi|pasta"],
  ["gnocchi", "gnocchi|noqui|noquis|nyoqui"],
  ["granoDorado", "arroz integral|brown rice|arros integral|quinoa|quinua|cuscus|couscous|bulgur|trigo sarraceno|espelta|mijo", "arroz integral|kinoa|kuskus"],
  ["arroz", "arroz|rice|arros", "arroz"],
  ["boniato", "boniato|batata|sweet potato|moniato|batata doce|calabaza|carbassa|pumpkin|cabaza", "batata|kalabaza"],
  ["patata", "patata|potato|potatoes|pataca|papas|yuca", "patata"],
  ["garbanzos", "garbanzo|cigro|chickpea|garavanzo", "txitxirio|garbantzu"],
  ["lentejas", "lenteja|llentia|llenties|lentil|lentella", "dilista"],
  ["guisantes", "guisante|pea|pesol|chicharo|edamame|haba|habitas", "ilar|ilarr"],
  ["judiasVerdes", "judia verde|judias verdes|mongeta tendra|mongetes tendres|green bean|feixon verde|xudia verde|xudias verdes", "leka"],
  ["alubias", "alubia|judia|judion|frijol|frijoles|mongeta|xudia|bean|faba|feixon", "babarrun|indaba"],
  ["espinacas", "espinaca|acelga|spinach|espinac|bleda|kale|col|col rizada|berza|repollo|grelos", "espinaka|ziazerba|zerba"],
  ["ensalada", "lechuga|canonigo|rucula|lettuce|enciam|leituga|brotes|endivia|escarola", "letxuga|uraza"],
  ["tomate", "tomate|tomato|tomatoes|tomaquet|tomata", "tomate"],
  ["pimiento", "pimiento|pebrot|pepper|pemento", "piper|piperr"],
  ["cebolla", "cebolla|onion|ceba|cebola|puerro|porro|cebolleta", "tipula|porru"],
  ["zanahoria", "zanahoria|carrot|pastanaga|pastanagues|cenoria", "azenario"],
  ["calabacin", "calabacin|pepino|zucchini|cucumber|carbasso|cogombre|cabacin|berenjena|alberginia|eggplant|berenxena", "kalabazin|luzoker|berenjena"],
  ["brocoli", "brocoli|broccoli|brecol|coliflor|cauliflower|romanesco|coles de bruselas", "brokoli|azalore"],
  ["esparragos", "esparrago|asparagus|esparrec", "zainzuri"],
  ["setas", "seta|champinon|champinones|mushroom|xampinyo|bolet|cogumelo", "perretxiko|txanpinoi|onddo"],
  ["maiz", "maiz|corn|sweetcorn|blat de moro|millo", "arto"],
  ["verduras", "verdura|menestra|salteado|vegetables|verdures|alcachofa|carxofa|remolacha", "barazki|orburu"],
  ["aguacate", "aguacate|avocado|alvocat", "ahuakate"],
  ["manzana", "manzana|apple|poma|pomes|maza|mazan", "sagar|sagarr"],
  ["pera", "pera|pear", "udare|madari"],
  ["platano", "platano|banana|platan|banano", "banana|platano"],
  ["naranja", "naranja|mandarina|clementina|orange|taronja|taronges|laranxa|laranja|pomelo|limon|llimona|lemon", "laranja|mandarina|limoi"],
  ["kiwi", "kiwi", "kiwi"],
  ["fresas", "fresa|maduixa|maduixes|strawberry|strawberries|amorodo|frambuesa|raspberry|raspberries|gerd", "marrubi|mugurdi"],
  ["uvas", "uva|grape|raim|cereza|cherry|cherries|cirera|cereixa", "mahats|gerezi"],
  ["arandanos", "arandano|nabiu|blueberry|blueberries|mora|berry|berries|frutos rojos|frutos del bosque|pasas|datil|datiles|ciruela|pruna", "ahabi"],
  ["sandia", "sandia|watermelon|sindria", "angurri"],
  ["melon", "melon|melo|mango|pina|pineapple|pinya|papaya|melocoton|peach|nectarina|albaricoque|albercoc|pressec|pexego|anana", "meloi|anana|mertxika|melokotoi"],
  ["fruta", "fruta|macedonia|fruit|fruita|froita", "fruta"],
  ["queso", "brie|camembert|manchego|gouda|emmental|havarti"],
  ["leche", "milk"],
  ["aceite", "aceite|oli|oil|olio|vinagre|vinegar", "olio|ozpin"],
  ["mantequilla", "mantequilla|margarina|butter|mantega|manteiga|ghee", "gurin"],
  ["semillas", "semilla|chia|lino|sesamo|pipas|seed|llavors|sementes"],
  ["anacardos", "anacardo|cashew|anacard", "anakardo"],
  ["pistachos", "pistacho|pistachio|festuc", "pistatxo"],
  ["aceitunas", "aceituna|oliva|olive", "oliba"],
  ["frutosSecos", "almendra|ametlla|ametlles|almond|nuez|nueces|nous|walnut|avellana|hazelnut|cacahuete|cacauet|peanut|fruto seco|frutos secos|fruit sec|fruits secs|froitos secos|nut|noz|noces|amendoa|abela", "intxaur|intxaurr|almendra|hurr|kakahuete|fruitu lehorr?"],
  ["polvo", "cacao|cocoa", "kakao"],
];

// El plural de una palabra. Además del de siempre (-s, -es), el del catalán: «patata, patates» y «meló, melons». En las palabras muy cortas no,
// que se parecerían a otras.
function conPlural(palabra) {
  if (/[a-z]{3}a$/.test(palabra)) return `${palabra.slice(0, -1)}(?:as?|es)`;
  if (/[a-z]{3}o$/.test(palabra)) return `${palabra}(?:[ne]?s)?`;
  return `${palabra}(?:e?s)?`;
}
// En euskera el artículo va pegado: «patata, patatak» y «arrain, arraina, arrainak».
const conArticulo = (palabra) => `${palabra}a?k?`;

// Las preposiciones y conjunciones que separan un alimento de lo que lo acompaña, en los cinco idiomas, y los signos que hacen lo mismo.
const SEPARA = / (?:con|en|a|al|als|ao|aos|sin|y|e|i|amb|sense|sen|with|without|in|and|eta) |[(,/+&]/;

// Cada pieza, con sus palabras en una sola expresión: se prepara una vez, al cargar, porque el menú pregunta por cinco comidas a la vez.
// Las alternativas, de más larga a más corta: una expresión se queda con la primera que encaja, no con la más larga.
const enPartes = (palabras) => (palabras ? palabras.split(/\|(?![^(]*\))/) : []);
const preparar = (pieza, formas) => ({ pieza, buscar: new RegExp(`(?:^|[^a-z])(${formas.join("|")})(?![a-z])`) });
const deLargaACorta = (a, b) => b.length - a.length;
const prepararLista = (lista) => lista.map(([pieza, palabras, euskera]) => preparar(pieza, [
  ...enPartes(palabras).map((p) => [p, conPlural(p)]),
  ...enPartes(euskera).map((p) => [p, conArticulo(p)]),
].sort(([a], [b]) => deLargaACorta(a, b)).map(([, forma]) => forma)));
const LISTAS = [prepararLista(QUE_ES), prepararLista(INGREDIENTES)];
// Las que llevan la preposición dentro: «arroz con leche», «proteína en polvo».
const EXPRESIONES = [...QUE_ES, ...INGREDIENTES]
  .map(([pieza, palabras]) => [pieza, enPartes(palabras).filter((p) => SEPARA.test(p.replace(/\(.*?\)/g, "x"))).sort(deLargaACorta)])
  .filter(([, palabras]) => palabras.length)
  .map(([pieza, palabras]) => preparar(pieza, palabras));

// Lo primero que sale en el nombre; a igualdad, lo más largo.
function enLaLista(lista, nombre) {
  let mejor = null;
  lista.forEach(({ pieza, buscar }) => {
    const m = buscar.exec(nombre);
    if (!m) return;
    const desde = m.index + m[0].length - m[1].length;
    const gana = !mejor || desde < mejor.desde || (desde === mejor.desde && m[1].length > mejor.largo);
    if (gana) mejor = { pieza, desde, largo: m[1].length };
  });
  return mejor;
}

// La pieza que dice un nombre ya normalizado, o null. La regla, arriba.
function porElNombre(nombre) {
  const corte = nombre.search(SEPARA);
  const expresion = enLaLista(EXPRESIONES, nombre);
  if (expresion && (corte < 0 || expresion.desde <= corte)) return expresion.pieza;
  const enTrozo = (trozo) => enLaLista(LISTAS[0], trozo) || enLaLista(LISTAS[1], trozo);
  const mejor = (corte > 0 && enTrozo(nombre.slice(0, corte))) || enTrozo(nombre);
  return mejor && mejor.pieza;
}

// Si el nombre no dice nada, la de su carpeta del catálogo.
export const PIEZA_DE_LA_CARPETA = {
  proteinas: "filete", embutido_fiambre: "embutido", carbohidratos: "granoDorado", panes: "tostada", cereales: "cerealesClaros", legumbres: "alubias",
  vegetales: "verduras", frutas: "fruta", lacteos: "yogur", grasas: "aceite", frutos_secos: "frutosSecos", snacks_procesados: "galletas",
};

// La misma palabra es otra cosa según con qué vaya: el pavo de la carpeta del embutido son lonchas, no un filete; y la hamburguesa y la
// picada de ave son claras.
const ES_DE_AVE = /(?:^|[^a-z])(?:pollo|pavo|chicken|turkey|pollastre|polo|oilasko)/;
function afinar(pieza, nombre, categoria) {
  if (categoria === "embutido_fiambre" && (pieza === "pollo" || pieza === "filete")) return "fiambre";
  if (pieza === "hamburguesa" && ES_DE_AVE.test(nombre)) return "hamburguesaClara";
  if (pieza === "picada" && ES_DE_AVE.test(nombre)) return "picadaClara";
  return pieza;
}

// `alimento`: { id, name, categoria }. Vale también uno que ya no está en el catálogo, con solo el nombre que dejó en el menú. No se puede
// elegir el dibujo a mano: sería un dato nuevo del alimento.
export function piezaDe(alimento) {
  if (!alimento) return "generico";
  if (PIEZA_DE_LA_SEMILLA[alimento.id]) return PIEZA_DE_LA_SEMILLA[alimento.id];
  const nombre = normalizar(alimento.name);
  const porNombre = porElNombre(nombre);
  if (porNombre) return afinar(porNombre, nombre, alimento.categoria);
  return PIEZA_DE_LA_CARPETA[alimento.categoria] || "generico";
}

// ---------- El tamaño ----------
// Lo que crece con los gramos es la **superficie** del dibujo, no su ancho: con el doble de arroz, el montón ocupa el doble de plato. Con
// topes: por debajo de 0,6 no se reconocería y por encima de 1,6 no dejaría sitio a lo demás. Sin gramos (una verdura sin cantidad, un
// alimento que se borró), la ración corriente.
const ESCALA_MINIMA = 0.6;
const ESCALA_MAXIMA = 1.6;
const acotar = (x, min, max) => Math.min(max, Math.max(min, x));
export const escalaDe = (gramos, deReferencia) => (gramos === null ? 1 : acotar(Math.sqrt(gramos / deReferencia), ESCALA_MINIMA, ESCALA_MAXIMA));

const unidadesDe = ({ g, unidad, max }, gramos) => (unidad ? acotar(Math.round((gramos === null ? g : gramos) / unidad), 1, max) : 1);

// ---------- Lo que se sirve ----------
// 0 g es que no hay (el arroz bajado a 0 con el botón −) y no se dibuja; sin un número, no se sabe cuánto y se dibuja la ración corriente.
function gramosDe(valor) {
  const g = valor === null || valor === undefined || valor === "" ? NaN : Number(valor);
  return Number.isFinite(g) ? Math.max(0, g) : null;
}

// Junta lo que se sirve igual (dos panes, el arroz de dos filas): en el plato es un solo montón. Uno sin gramos cuenta como una ración
// corriente. `queda`: cuánto de ese montón se comió (de 0 a 1). Se coloca siempre con todo, y solo al pintarlo mengua: así, al quitar en
// «Cambié algo» uno de los dos panes, lo demás del plato no se mueve.
function juntar(alimentos) {
  const juntos = new Map();
  (alimentos || []).filter(Boolean).forEach(({ alimento, gramos, quitado }) => {
    const g = gramosDe(gramos);
    if (g === 0) return;
    const pieza = piezaDe(alimento);
    const grupo = juntos.get(pieza) || { pieza, filas: [] };
    grupo.filas.push({ g, pesa: g === null ? PIEZAS[pieza].g : g, quitado: !!quitado });
    juntos.set(pieza, grupo);
  });
  const sumar = (filas) => filas.reduce((s, f) => s + f.pesa, 0);
  return [...juntos.values()].map(({ pieza, filas }) => {
    const p = PIEZAS[pieza];
    const comidas = filas.filter((f) => !f.quitado);
    const quitado = !comidas.length;
    const gramos = filas.length === 1 ? filas[0].g : sumar(filas);
    const quedan = quitado || comidas.length === filas.length ? gramos : sumar(comidas);
    const escala = escalaDe(gramos, p.g);
    return { ...p, clave: pieza, pieza, gramos, quitado, escala, queda: escalaDe(quedan, p.g) / escala, n: unidadesDe(p, quedan) };
  });
}

// ---------- En qué se sirve ----------
// Por el nombre del plato: si **empieza** por un guiso («Lentejas estofadas», «Crema de calabaza») o dice en cualquier parte que lo es
// («Ternera guisada», «Chicken soup»). Empezar importa: «Tostadas con jamón cocido» no es un cocido. Y hay cremas que se untan.
const SE_UNTA = "cacahuete|cacauet|almendra|ametlla|avellana|cacao|cacau|chocolate|xocolata|queso|formatge|queixo|arroz|limon";
const ES_GUISO = new RegExp(
  "^(?:(?:el|la|los|las|les|els|o|a|os|as|un|una|plato de|plat de|prato de|bol de) )*"
  + `(?:guiso|guisat|potaje|potatge|pote|cocido|fabada|puchero|sopa|zopa|salda|brou|caldo|crema(?= de (?!${SE_UNTA}))|escudella|caldereta|marmitako|lentejas|llenties|lentellas|dilistak)(?![a-z])`
  + "|(?:^|[^a-z])(?:guisad[oa]s?|estofad[oa]s?|estofat|caldos[oa]s?|soup|stew|curry)(?![a-z])",
);
// Lo que va en plato llano lleve lo que lleve: unas tostadas con hummus, una ensalada de lentejas.
const ES_DE_LLANO = /^(?:tostadas?|tostas?|torrad(?:a|as|es)|ogi|toast|bocadillos?|bocatas?|entrepans?|sandwich(?:es)?|hamburgues(?:a|as|es)|burger|wraps?|tortitas?|fajitas?|burritos?|tacos?|quesadillas?|pizzas?|ensaladas?|amanid(?:a|es)|entsalada|yogur|yogurt|iogurt?|jogurt)(?![a-z])|(?:^|[^a-z])salad$/;
const CARNE_DE_PLANCHA = (x) => x.rol === "proteina";

const vaEnBol = (comida) => comida.every((x) => x.enBol) && comida.some((x) => x.rol === "cuchara" || x.pideBol || x.conCereales);

// Hondo: un plato que se llama guiso o sopa, o algo de cuchara que no acompaña a un filete ni va con pan. El puré y los garbanzos son
// también guarnición, así que solo lo piden si no hay ningún hidrato más (`solo`).
function vaEnHondo(comida, nombre) {
  const plato = normalizar(nombre).trim();
  if (ES_DE_LLANO.test(plato)) return false;
  if (ES_GUISO.test(plato)) return true;
  if (comida.some(CARNE_DE_PLANCHA) || comida.some((x) => x.pieza === "tostada" || x.pieza === "barra")) return false;
  return comida.some((x) => x.hondo && (!x.solo || !comida.some((y) => y !== x && (y.rol === "hidrato" || y.rol === "verdura"))));
}

function recipienteDe(comida, bebidas, nombre) {
  if (!comida.length) {
    if (!bebidas.length) return "llano";
    return bebidas[0].pieza === "cafe" || bebidas[0].pieza === "infusion" ? "taza" : "vaso";
  }
  if (vaEnBol(comida)) return "bol";
  return vaEnHondo(comida, nombre) ? "hondo" : "llano";
}

// ---------- El sitio de cada cosa ----------
// Radio libre dentro de cada recipiente, y cuánto se puede llenar sin que se amontone (en parte de su superficie).
const SITIO = { llano: { radio: 76, lleno: 0.74 }, hondo: { radio: 62, lleno: 0.72 }, bol: { radio: 62, lleno: 0.62 } };
// Dos vecinos pueden montarse un poco, que es lo que hace que parezca un plato servido y no piezas sueltas.
const ROCE = 0.93;
const VUELTAS = 90;
const PRUEBAS = 7;
const SE_PISAN_MUCHO = 0.25;
// Más de siete cosas en un plato ya no se distinguen: se dibujan las más grandes.
export const MAXIMO_EN_EL_PLATO = 7;
// Abajo (delante) la proteína, y lo demás alrededor, como en el boceto: el hidrato a la izquierda y la verdura a la derecha.
const ORDEN_DE_ROL = { hidrato: 0, verdura: 1, cuchara: 2, otro: 3, proteina: 4 };

// Cada cuerpo es una cápsula tumbada: un círculo de radio `r` estirado `largo` a cada lado. Así un filete cabe donde cabe de verdad.
const superficie = ({ r, largo }) => Math.PI * r * r + 4 * r * largo;

function separar(a, b) {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const hueco = Math.max(0, Math.abs(dx) - a.largo - b.largo);
  const distancia = Math.hypot(hueco, dy);
  const falta = (a.r + b.r) * ROCE - distancia;
  if (falta <= 0) return;
  // Uno encima de otro: se separan hacia arriba y hacia abajo, que es como hay más sitio en un plato con cosas alargadas.
  const ux = distancia > 0.01 ? (hueco / distancia) * Math.sign(dx) : 0;
  const uy = distancia > 0.01 ? dy / distancia : 1;
  a.x -= (ux * falta) / 2;
  a.y -= (uy * falta) / 2;
  b.x += (ux * falta) / 2;
  b.y += (uy * falta) / 2;
}

function meter(c, radio) {
  const punta = Math.abs(c.x) + c.largo;
  const distancia = Math.hypot(punta, c.y);
  const sobra = distancia - Math.max(0, radio - c.r);
  if (sobra <= 0 || distancia === 0) return;
  c.x -= ((Math.sign(c.x) * punta) / distancia) * Math.min(sobra, Math.abs(c.x));
  c.y -= (c.y / distancia) * sobra;
}

// El conjunto, en medio del plato: lo que ocupa a un lado del centro, lo mismo que al otro.
function centrar(puestos, radio) {
  if (!puestos.length) return puestos;
  const extremos = (eje, alcance) => (Math.max(...puestos.map((c) => c[eje] + alcance(c))) + Math.min(...puestos.map((c) => c[eje] - alcance(c)))) / 2;
  const dx = extremos("x", (c) => c.r + c.largo);
  const dy = extremos("y", (c) => c.r);
  puestos.forEach((c) => { c.x -= dx; c.y -= dy; meter(c, radio); });
  return puestos;
}

// Cuánto se pisan los dos que más se pisan: 0, nada; 1, uno justo encima del otro.
function loQueSePisan(puestos) {
  const pares = puestos.flatMap((a, i) => puestos.slice(i + 1).map((b) => 1 - Math.hypot(Math.max(0, Math.abs(b.x - a.x) - a.largo - b.largo), b.y - a.y) / (a.r + b.r)));
  return Math.max(0, ...pares);
}

// Una vez puestos en círculo (el último, abajo), se empujan hasta que no se pisan y están dentro. Sin azar: la misma comida sale siempre igual.
function empujar(cuerpos, radio, encoger) {
  const n = cuerpos.length;
  const puestos = cuerpos.map((c, i) => {
    const angulo = Math.PI / 2 + ((i + 1) * 2 * Math.PI) / n;
    const lejos = n === 1 ? 0 : radio * 0.5;
    return { ...c, r: c.r * encoger, largo: c.largo * encoger, x: Math.cos(angulo) * lejos, y: Math.sin(angulo) * lejos };
  });
  for (let v = 0; v < VUELTAS; v++) {
    puestos.forEach((c) => { c.x *= 0.985; c.y *= 0.985; });
    puestos.forEach((a, i) => puestos.slice(i + 1).forEach((b) => separar(a, b)));
    puestos.forEach((c) => meter(c, radio));
  }
  return centrar(puestos, radio);
}

// Coloca los cuerpos. Si entre todos no caben, encogen **todos lo mismo**: así el que lleva más gramos sigue siendo el más grande. Con cosas
// alargadas la cuenta de la superficie se queda corta (dos filetes no llenan un círculo), y entonces se prueba algo más pequeño.
function colocar(cuerpos, { radio, lleno }) {
  const total = cuerpos.reduce((s, c) => s + superficie(c), 0);
  let encoger = Math.min(1, Math.sqrt((lleno * Math.PI * radio * radio) / (total || 1)), ...cuerpos.map((c) => radio / (c.r + c.largo)));
  let puestos = empujar(cuerpos, radio, encoger);
  for (let prueba = 0; prueba < PRUEBAS && loQueSePisan(puestos) > SE_PISAN_MUCHO; prueba++) {
    encoger *= 0.93;
    puestos = empujar(cuerpos, radio, encoger);
  }
  return puestos;
}

const redondo = (x) => Math.round(x * 10) / 10 || 0;
const paraPintar = (c) => ({ clave: c.clave, pieza: c.pieza, x: redondo(c.x), y: redondo(c.y), r: redondo(c.r * c.queda), largo: redondo(c.largo * c.queda), n: c.n, quitado: c.quitado, enCuenco: !!c.enCuenco });

// Lo que llena el fondo: el yogur o la leche del bol, y la crema o el caldo del plato hondo. También más ancho cuantos más gramos.
const FONDO = { bol: 58, hondo: 60 };
const fondoDe = (x, recipiente) => x && { clave: x.clave, pieza: x.pieza, r: redondo(acotar(FONDO[recipiente] * x.escala * x.queda, 46, 68)), quitado: x.quitado };
const masGrande = (lista) => lista.reduce((m, x) => (!m || x.escala > m.escala ? x : m), null);

function separarFondo(comida, recipiente) {
  if (recipiente === "bol") return masGrande(comida.filter((x) => x.rol === "cuchara" || x.conCereales));
  if (recipiente === "hondo") return masGrande(comida.filter((x) => x.crema));
  return null;
}

// El queso rallado, encima de la pasta o de lo que haya de hidrato; lo demás (el aceite, las semillas), repartido por el centro.
function encimaDe(x, puestos) {
  const debajo = x.pieza === "quesoRallado" ? masGrande(puestos.filter((c) => c.rol === "hidrato")) || masGrande(puestos) : null;
  const r = Math.min(x.r * x.escala, debajo ? debajo.r * 0.85 : 62);
  return paraPintar({ ...x, x: debajo ? debajo.x : 0, y: debajo ? debajo.y : 0, r, largo: 0 });
}

// La bebida que acompaña a un plato, en una esquina, sobre el borde. Sola, es ella la que llena el dibujo.
const ESQUINAS = [[56, -62], [-60, -62]];
function bebidasDe(bebidas, sola) {
  return bebidas.slice(0, sola ? 1 : ESQUINAS.length).map((b, i) => {
    const [x, y] = sola ? [0, 0] : ESQUINAS[i];
    const r = sola ? acotar(46 * b.escala, 38, 56) : acotar(b.r * b.escala, 20, 34);
    return paraPintar({ ...b, x, y, r, largo: 0 });
  });
}

// El plato de una comida. `alimentos`: [{ alimento: { id, name, categoria } | null, gramos, quitado }] (lo da `alimentosDeComida`, abajo).
// `nombre`: el del plato, si tiene («Lentejas estofadas»). Devuelve lo que hay que pintar, de atrás adelante:
//   { recipiente: "llano" | "hondo" | "bol" | "taza" | "vaso", fondo, piezas, encima, bebidas, sinSitio }
// `sinSitio`: cuántas cosas no se han dibujado por no caber. La lista de al lado las dice todas.
export function platoServido(alimentos, { nombre = "" } = {}) {
  const todo = juntar(alimentos);
  // La leche es lo que llena el bol si hay cereales; si no, un vaso.
  const hayCereales = todo.some((x) => x.pideBol);
  const esBebida = (x) => x.rol === "bebida" && !(x.conCereales && hayCereales);
  const bebidas = todo.filter(esBebida);
  const resto = todo.filter((x) => !esBebida(x));
  // La proteína o el cacao en polvo, con la leche y nada más, van dentro del vaso.
  const comida = bebidas.length && resto.every((x) => x.pieza === "polvo") ? [] : resto;
  const recipiente = recipienteDe(comida, bebidas, nombre);
  const sola = recipiente === "taza" || recipiente === "vaso";
  const fondo = separarFondo(comida, recipiente);

  const cuerpos = comida.filter((x) => x !== fondo && x.rol !== "encima").map((x) => ({ ...x, r: x.r * x.escala, largo: x.largo * x.escala }));
  const caben = new Set([...cuerpos].sort((a, b) => superficie(b) - superficie(a)).slice(0, MAXIMO_EN_EL_PLATO));
  const ordenados = cuerpos.filter((c) => caben.has(c)).sort((a, b) => (ORDEN_DE_ROL[a.rol] ?? 3) - (ORDEN_DE_ROL[b.rol] ?? 3));
  const puestos = sola ? [] : colocar(ordenados, SITIO[recipiente]);
  const servidas = bebidasDe(bebidas, sola);

  return {
    recipiente,
    fondo: fondoDe(fondo, recipiente),
    piezas: [...puestos].sort((a, b) => a.y - b.y).map(paraPintar),
    encima: comida.filter((x) => x.rol === "encima").map((x) => encimaDe(x, puestos)),
    bebidas: servidas,
    sinSitio: cuerpos.length - ordenados.length + bebidas.length - servidas.length,
  };
}

// ---------- De una comida del menú a lo que se sirve ----------
// La carpeta de un hueco del menú, para lo que solo tiene nombre (una verdura sin alimento, un plato cuyo alimento se borró).
const CARPETA_DEL_COMPONENTE = { protein: "proteinas", carbo: "carbohidratos", verdura: "vegetales", garbanzos: "legumbres", grasaExtra: "grasas", aceiteExtra: "grasas" };

const conAlimento = (data, foodId, nombre, componente) => getFood(data, foodId) || { id: null, name: nombre || "", categoria: CARPETA_DEL_COMPONENTE[componente] || null };

// Lo que lleva una comida del menú, para `platoServido`, con las mismas claves de línea que «Cambié algo» (lineasComida). `cambios`: los de
// esa ventana ({ [clave]: { foodId, gramos } | { omitido: true } }): lo cambiado sale ya cambiado y lo que no se comió, marcado `quitado`.
// `extras`: lo que se comió de más, [{ foodId, gramos }].
export function alimentosDeComida(data, meal, { cambios = {}, extras = [] } = {}) {
  const lineas = lineasComida(data, meal);
  const alimentos = mealComponents(data, meal).flatMap((c) => {
    const suyas = lineas.filter((l) => l.componente === c.slotKey);
    // Sin ninguna línea: su alimento se borró del catálogo o no tiene los gramos puestos. Queda el nombre.
    if (!suyas.length) return [{ clave: c.slotKey, alimento: conAlimento(data, null, c.label, c.slotKey), gramos: null, quitado: false }];
    return suyas.map((l) => {
      const cambio = (cambios || {})[l.clave];
      if (cambio && cambio.foodId) return { clave: l.clave, alimento: conAlimento(data, cambio.foodId, "", l.componente), gramos: cambio.gramos, quitado: false };
      // 0 g con sus raciones puestas es un dato que falta, no un «no me puse».
      const gramos = l.gramos > 0 || c.raciones === 0 ? l.gramos : null;
      return { clave: l.clave, alimento: conAlimento(data, l.foodId, l.nombre, l.componente), gramos, quitado: !!(cambio && cambio.omitido) };
    });
  });
  const deMas = (extras || []).filter((x) => x && getFood(data, x.foodId)).map((x, i) => ({ clave: `extra:${i}`, alimento: getFood(data, x.foodId), gramos: x.gramos, quitado: false }));
  return [...alimentos, ...deMas];
}

// El plato de una comida del menú, de una vez. Un plato cerrado o un desayuno con nombre lo lleva: «Lentejas» va en plato hondo.
export const platoDeComida = (data, meal, opciones) => platoServido(alimentosDeComida(data, meal, opciones), { nombre: (meal && (meal.closedDish || meal.item)) || "" });

// Lo mismo para la pantalla del menú, que ya trae la lista con lo marcado (`alimentosDeLaComida`, logica/menu-dia.js): lo que no se comió sale quitado. Lo que se
// borró del catálogo dentro de un plato no tiene ni nombre, y no se dibuja.
export const alimentosParaServir = (data, alimentos) => alimentos
  .filter((a) => a.nombre)
  .map((a) => ({ clave: a.clave, alimento: conAlimento(data, a.foodId, a.nombre, a.clave.split(":")[0]), gramos: a.gramos, quitado: a.estado === "noComido" }));
