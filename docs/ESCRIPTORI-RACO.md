# Racó de treball · 18 de desembre de 2026

La vista principal d’[Escriptori](https://ortogra.fi/escriptori/) segueix el [croquis de l’autor](references/mockup-escriptori.png): una cantonada propera de taula, arxivadors recolzats i descobertes girant el cap. La finestra és a l’esquerra del dibuix. La portada ofereix un únic accés; `/escriptori-v2/` redirigeix al principal. L’escena anterior i els seus minijocs es conserven a `/escriptori/anterior.html`.

## Càmera: cadira i lectura

L’ull d’exploració és a `[-0.22, 1.06, 0.53]` metres, 30 cm a la dreta de la primera prova. La mirada inicial té inclinació `-0.42`, gir `-0.14` radians i camp vertical de 50°. En mòbil mira una mica cap al primer grup. Arrossegar el fons o un material i les fletxes giren la mirada. La roda fa zoom òptic suau entre 34° i 62° sense alterar ni la posició ni la inclinació. S’admeten esdeveniments de roda expressats en píxels, línies o pàgines; Ctrl+roda queda per al navegador. «Mirada inicial» restaura també els 50°. Un clic sense arrossegar obre el recurs. No hi ha captura obligatòria del punter.

El gir horitzontal va de `-1.40` a `1.10` radians i el vertical de `-1.20` a `0.70`. Es poden descobrir la finestra, els papers, les carpetes, la làmpada i la prestatgeria superior. «Projectes» dona accés als nou recursos sense haver de trobar-los a l’escena.

En obrir un projecte, la càmera segueix el material des de la cadira fins a una vista zenital amb un camp de 50°. L’alçada de lectura s’adapta a la proporció de pantalla, amb un mínim de 76 cm sobre el material. La informació i els botons queden fora del material. Els fulls i les tres maquetes es poden acostar des d’aquesta vista.

En lectura, arrossegar amb el ratolí o amb el dit permet mirar el projecte des de diferents angles. Amb el focus al llenç, les fletxes amunt i avall canvien la inclinació i Inici recupera la vista zenital. Un clic o toc fora del material el desa. El llindar de 6 píxels evita que un arrossegament el tanqui. La creu i Esc continuen disponibles. En tornar, el gir afegit es desfà durant el trajecte i es recuperen la posició, l’orientació i el zoom previs.

`journey.js` defineix recorreguts reversibles per a la disposició actual. Els arxivadors surten del grup abans de girar i els de la dreta es desvien cap a l’esquerra per salvar la capsa. Les carpetes pugen per sobre de l’alçada mesurada de la tapa de Relleu, amb 7,5 cm de marge per al punt de transport. Si es mouen els mobles cal tornar a comprovar els recorreguts.

## Obertura sense esperar tots els exemples

L’obertura inicia alhora la descàrrega de la primera parella de fulls i el moviment físic. La preparació dels veïns de l’arxivador dura 220 ms; no espera la xarxa. Es demana només la mostra central, i les altres dues es carreguen quan es consulten. Relleu carrega primer una maqueta detallada i després les altres sota demanda.

Els darrers dos projectes conserven les seves textures de paper en memòria, evitant tornar-les a descarregar a cada obertura. Els exemples evictats s’alliberen de la GPU. Si la xarxa triga més que el trajecte, es conserva el missatge de preparació sobre el material obert. Hi ha un límit d’espera de 20 segons; un error retorna el material, restaura la càmera i reactiva els controls perquè es pugui tornar a provar.

## Distribució i controls físics

- Plec, Trama i Ressò es recolzen entre ells i contra un lateral de fusta que deixa lliure el pas davant de l’ampit.
- Sentit, Fil i Compte i Món a mà es recolzen cap al costat contrari amb un subjectallibres metàl·lic en L.
- La planta és a l’ampit i el pot buit de llapis és damunt de la taula. No travessen el suport dels arxivadors.
- Relleu comença amb la capsa oberta i una còpia lleugera de la maqueta real. Els models detallats es carreguen en obrir-la.
- Pauta és una pila irregular de fulls impresos; Pentagrama queda més a la dreta i al fons. Les mostres comparteixen controls amb els altres projectes.
- L’interruptor és a la base de la làmpada, prop del costat dret de la taula, amb un cable que baixa per la vora. El clic físic i el botó de llum comparteixen estat. S’ha retirat l’interruptor de la paret.
- La grapadora respon amb una pressió real del capçal i el so enregistrat existent.

`createBinderShelf` conserva els recolzaments amb els paràmetres opcionals `right` i `leanSign`, sense canviar els valors de l’escena arxivada. Els veïns es redrecen abans de retirar un arxivador i tornen a recolzar-se quan és fora. Les etiquetes baixen lleugerament perquè el nom sigui llegible amb la part superior fora del marc.

## Acabat i exterior

Els lloms i les tapes conserven les coordenades de la tela abans que el pes de les fitxes deformi el cartró. Així, quan l’arxivador es corba o s’obre, els plecs, els cantells fregats i el desgast al voltant de l’anella l’acompanyen. Les etiquetes tenen petits canvis d’inclinació, ombra de l’adhesiu i una punta aixecada. A la taula, els mapes de color, relleu i rugositat segueixen el mateix tall de fusta. La zona d’escriptura està més polida i hi ha petites ratllades i una marca de tassa incompleta.

`contacts.js` dibuixa els contactes en una sola crida amb `InstancedMesh`. Combina una ombra curta al punt de suport amb una de més difusa, segons l’alçada i la inclinació de la base. El peu metàl·lic del subjectallibres rep l’ombra a la seva cota. Quan un arxivador surt, també s’aclareix el lateral del veí que queda exposat. És una aproximació local que complementa el mapa d’ombres del sol o de la làmpada. No requereix cap passada de pantalla completa.

El 16/12/2026, a la vista inicial de tarda en Chrome a 1.280 × 800 amb el mapa d’ombres en memòria, la segona iteració va passar de 226 a 211 crides de dibuix, de 62.423 a 60.361 triangles i de 27 a 25 textures. La prova d’eficiència mesura a part el fotograma que renova el mapa (445 crides), comprova el contacte entre Plec i Trama i verifica que es recuperi en tornar l’arxivador.

En alternar la versió `2c41407` i aquesta en el mateix navegador, la mediana del temps per fotograma a la vista fixa va passar de 7,70 a 7,45 ms (15 lots de 20 dibuixos per versió, després de l’escalfament, amb sincronització al final de cada lot). La variació entre lots és més gran que la diferència entre versions. En el gir de 28 fotogrames es van conservar les dues actualitzacions d’ombres amb 236 crides de dibuix de mitjana.

Després de la primera prova pixelada, l’escena explorable recupera més resolució i interpolació suau: el canvas deixa d’utilitzar `image-rendering: pixelated`. Es conserva una resolució moderada i es prescindeix de MSAA; la interfície HTML manté la seva resolució. En lectura, les fitxes recuperen fins a 1,5 píxels per píxel CSS. No es pixelitzen les imatges font de les fitxes. El petit relleu procedural de la pàtina també s’ha suavitzat per evitar un aspecte massa granulat.

`patina.js` utilitza un únic camp procedural de 256 × 256 amb soroll interpolat a tres escales. Dues lectures del camp separen taques àmplies i porus fins, sense el patró d’ones repetitiu anterior. Cada material té un desplaçament diferent. Un atribut estàtic de coordenades de cara concentra el fregament irregular a les vores. Modula color i rugositat, conservant els mapes PBR locals; la tela utilitza un relleu normal més discret i evita el relleu procedural que donava taques excessives. No es descarreguen textures noves ni s’afegeixen polígons. Les petites ratlles de la taula tenen longituds i posicions irregulars, més concentrades a la zona de treball.

El test i el pot de llapis tenen rugositat alta, sense vernís transparent i amb reflex ambiental reduït. El camp compartit introdueix variacions fines de color i porus. Dues ombres de contacte petites els arrelen a l’ampit i la taula, independentment de les ombres projectades. S’ha ajustat el biaix de les ombres direccionals per reduir separacions aparents entre objecte i superfície.

Les etiquetes dels arxivadors són paper amb material il·luminat, no superfícies que conserven la brillantor quan s’apaguen els llums. De nit la llum ambiental i els reflexos de l’entorn baixen molt; en apagar la làmpada només queda una il·luminació residual molt feble. La fotografia exterior i la pols segueixen aquest nivell. La làmpada projecta ombres a la nit amb un mapa de 1.024 px i filtre PCF; durant el dia s’utilitza la projecció del sol. Les fitxes consultades conserven la seva nitidesa i ajusten la brillantor al dia i a la làmpada. Apagar el llum de taula de dia manté la llum natural de la finestra.

La finestra del racó s’orienta a **sud**, per rebre sol tant al matí com a la tarda. `solarLight` conserva el càlcul astronòmic de data i hora de Catalunya i admet l’orientació de l’estança; el valor per defecte continua sent sud-oest per a l’escena arxivada. El sol direccional es col·loca a partir del seu propi objectiu, sense el desplaçament vertical anterior que desalineava la direcció. Travessa l’obertura real; les parets, el marc, el test, les fulles i els llapis projecten les ombres. No s’hi afegeix cap disc solar ni focus emissiu visible des de la finestra.

El mapa solar es manté a 1.024 px, amb una projecció de 2,9 × 2,4 m centrada en la taula i amb la matriu de projecció actualitzada explícitament. Això concentra el detall sobre els objectes petits. La llum indirecta de dia s’ha reforçat moderadament, i la làmpada perd força durant el dia per donar protagonisme a la llum natural. La foscor nocturna es conserva.

La icona de rellotge dels controls recupera el **regulador d’hora**, amb selector de data, hora precisa i una barra lliscant de tot el dia. El sol respecta l’estació de l’any. La prova manual és temporal i no s’escriu a l’emmagatzematge local; «Hora actual» retorna al rellotge automàtic, que s’actualitza cada minut i quan la pestanya torna a ser visible. Canviar l’hora conserva la tria explícita de la làmpada i el tema de la interfície. El quadre s’ancora al botó, s’adapta a pantalles petites i en altura reduïda té desplaçament intern. Es tanca en obrir un material.

`garden.js` conserva la fotografia al fons i construeix dues branques tridimensionals a 1,53 i 2,15 m del pla d’origen. Cada branca sencera es dibuixa en una crida. Les fulles tenen un plec central, la base es mou amb la branca i les puntes tremolen per separat. Les ràfegues arriben a cada pla amb un retard diferent. Quan la finestra queda fora de camp, s’omet el dibuix del jardí. El vidre i el marc continuen girant junts amb la frontissa i l’obertura controla també el filtre del so.

El pas ocasional de núvols atenua gradualment la llum del jardí i fins a un 27 % del sol directe. També ho reflecteix la pols, que llegeix la mateixa intensitat. La simulació conserva la posició solar i reutilitza el mapa d’ombres. Amb moviment reduït la llum es manté estable i s’atura el vent.

## Pols, planta i mosca

La pols utilitza 820 punts en un únic dibuix amb moviment al shader. Es concentra prop de la zona visible, amb més densitat i una mida i deriva una mica més evidents; els contorns continuen sent suaus. `sunlit-dust.js` comprova per a cada partícula si el raig cap al sol travessa l’obertura de la finestra i si un objecte el tapa, reutilitzant el mateix mapa solar. Dins de la llum directa les partícules brillen més, amb un límit suau a les vores de l’obertura; fora en queda una presència indirecta més discreta. La mida depèn de la distància i la llum. No s’afegeixen rajos rectes, volums de render, nous llums ni mapes d’ombres per a la pols.

`plant.js` agrupa les 26 fulles en una sola malla animada amb una articulació a cada pecíol. Les tiges arriben als punts de gir i els nervis comparteixen una textura generada al navegador. Això estalvia els 19.968 triangles dels nervis del model original. Les fulles responen amb rigideses diferents a la mateixa ràfega que es veu a fora, amb un retard de 340 ms i més amplitud si la finestra és oberta.

El so de les fulles utilitza el [chime enregistrat aportat per l’autor](../assets/desk/audio/README.md#dring-de-les-fulles), servit localment (32.640 bytes). `escriptori/leaf-chime.js` el descodifica una sola vegada i crea una veu nova en cada entrada del punter en una fulla, encara que altres drings estiguin sonant. Cada veu puja aleatòriament entre 3 i 10 semitons, evita repetir el to anterior i té un volum molt baix. No hi ha un interval global entre fulles. Mantenir el punter dins de la mateixa fulla no el repeteix; sortir-ne i tornar-hi sí. Un escombrat ràpid comprova fins a 16 punts intermedis per conservar els contactes.

Les malles individuals es conserven només per detectar el punter, amb el mateix gir de cada fulla visible. El contacte impulsa la fulla concreta i la direcció del gest en determina el sentit. Cada fulla té un límit d’impuls propi de 120 ms, independent del so. El test, la terra i les tiges són silenciosos. Amb moviment reduït es pot sentir el dring sense animar les fulles.

Les veus respecten el silenci, el focus i la política d’activació del navegador de l’ambient compartit. Silenciar cancel·la també els contactes pendents de la primera descàrrega, per evitar reproduir-los després de reactivar el so. No es descarrega el banc de fregaments en tocar una fulla. L’escena arxivada manté els seus enregistraments i accions anteriors.

La mosca alterna repòs, passejades i vols autònoms. Les pauses, els punts de repòs, el nombre de corbes i les desviacions del vol varien, amb aleatorietat nova a cada visita. Els vols duren entre 0,38 i 1,3 segons segons el recorregut. En un 35% dels intents es prova un lloc a 156–252 px del punter recent; si no és una superfície vàlida s’explora de forma independent. La resta d’intents no depenen del punter. Acostar-se a menys de 48 px la fa fugir.

La mosca alterna vols baixos sobre la taula amb trajectes més alts i girs amb inclinació del cos. Quan s’espanta arrenca de seguida. En vols llargs pot frenar un instant abans d’aterrar. En caminar avança a petits impulsos i alterna dos grups de tres potes. De tant en tant es frega les potes davanteres en repòs. Les ales es pleguen sobre el dors quan camina o s’atura.

Els punts de repòs es comproven sobre els sòlids visibles. Abans de caminar es validen vuit punts, les diferències de nivell i les normals de la superfície. En vol i caminant, un raig curt ressegueix el segment entre la posició anterior i la següent del cos, amb 3,5 mm de marge. Al primer obstacle sòlid, inclòs el vidre, la mosca s’atura a 4 mm de la superfície, s’hi orienta i reposa. Les ales no tenen un volum de col·lisió propi. En repòs s’omet aquest càlcul. Durant la consulta d’un recurs la mosca queda oculta. Amb moviment reduït s’aturen les animacions. No s’envien les decisions de la mosca ni la posició del punter a l’analítica.

## Rendiment i comprovacions

El racó utilitza `assets/desk/corner.glb` (2.216.836 bytes). El fitxer original `escriptori.glb` (4.618.496 bytes) continua disponible per a l’escena arxivada. Després d’una exportació de Blender, executa `node tools/prepare-desk-corner-model.cjs` i tot seguit `node tools/prepare-desk-loading.cjs`. L’extractor copia la geometria dels objectes seleccionats sense reduir-ne la precisió ni els polígons. Conserva l’ancoratge del pot que es reconstrueix en codi i omet la sala antiga i les textures incrustades que el racó substitueix.

Els onze recursos de l’índex inicial passen de 10.326.516 a 7.924.856 bytes. Aquesta suma exclou codi, interfície i àudio. El vent es prepara amb prioritat alta i la vista no n’espera la descodificació. Les descàrregues dels models i les textures se solapen amb la preparació de les etiquetes. El muntatge conserva l’ordre del catàleg.

El mapa d’ombres es renova quan canvia la llum o es mou un objecte que projecta ombra, també quan el moviment reduït aplica la posició final directament. Girar la càmera i canviar de fitxa reutilitzen el mapa entre actualitzacions ambientals. Els contactes s’actualitzen quan es desplacen els materials. El punter només comprova triangles de la planta si el raig travessa la zona que poden ocupar les fulles en reposar o doblegar-se.

La tercera iteració ajusta el volum de la planta segons l’angle de les fulles perquè la càmera i el sol decideixin per separat si l’han de dibuixar. El jardí es comprova contra l’obertura de la finestra. Els recursos inicials de l’índex es mantenen en 7.924.856 bytes. La textura de nervis i les dades d’articulació es generen al navegador.

Comparació local amb `3a2d90f` en Chrome a 1.280 × 800. S’han alternat les dues versions, repetint la prova en ordre invers. Cada tanda consta de 23 lots de 15 fotogrames amb animació, un recàlcul d’ombres per lot i sincronització al final. Els intervals mostren les dues medianes del temps per fotograma. Les crides corresponen a la mitjana d’un lot amb la mosca en repòs.

| Vista | Temps anterior | Temps actual | Crides anteriors | Crides actuals |
|---|---:|---:|---:|---:|
| Taula | 5,00–5,07 ms | 4,87–5,27 ms | 227 | 219 |
| Finestra oberta | 3,07–3,27 ms | 2,80–3,07 ms | 129 | 108 |
| Planta | 3,93–4,00 ms | 3,73–3,93 ms | 165 | 135 |

Els valors serveixen per comparar el cost local de dibuix. La cadència visible també depèn del dispositiu, del navegador i del límit de l’animació ambiental.

Amb el servidor local en marxa, `node tools/check-desk-corner-efficiency.cjs` reté el vent i el model per comprovar la càrrega independent. Compara també les ombres amb un recàlcul complet en obrir i tancar Plec i la finestra, i comprova quins materials s’animen amb el punter. El 16/12/2026, en un gir de 28 fotogrames a 1.280 × 800 amb Chrome i gràfics Intel, les actualitzacions del mapa van passar de 28 a 2 i les crides mitjanes de dibuix de 475 a 252. Les xifres depenen de la vista, el dispositiu i la cadència de pantalla.

L’exploració es limita a una escala màxima d’1,05, amb un sostre de 1.440 × 900. En una vista de 1.440 × 844 i densitat 1 es dibuixa a la mida CSS, amb una interpolació més suau que en la primera prova a escala 0,8. Es manté el mapa d’ombres de 1.024 px i la densitat limitada en pantalles d’alta resolució. La reducció de píxels i de mostres no garanteix un increment concret d’FPS: també hi influeixen les crides de dibuix, els shaders i el dispositiu.

L’ambient tranquil es redibuixa a un màxim aproximat de 30 Hz. Durant el vol o les passejades de la mosca, el zoom o la reacció de les fulles, s’utilitza `requestAnimationFrame` a ritme de pantalla. Les ombres ambientals s’actualitzen a 4 Hz. La pestanya oculta atura el render. Els comptadors del header són locals i no consulten la GPU amb esperes bloquejants. Les àrees interactives es recalculen també quan canvia la projecció del zoom.

`focus.js` afegeix un desenfocament perifèric opcional: el centre queda nítid i els marges barregen mostres properes amb un radi màxim de 2,2 píxels (1,35 en pantalles petites). És un efecte de lent segons posició a la pantalla, no una simulació de profunditat de camp amb mapa de profunditat. Es dibuixa l’escena una sola vegada en un buffer HDR limitat a la resolució del visor, i un triangle final aplica el filtrat i la conversió de color, seguint el patró de sortida de [Three.js](https://github.com/mrdoob/three.js/blob/r180/examples/jsm/postprocessing/OutputPass.js). No hi ha un segon recorregut de la geometria. La prova local registra 220 crides sense l’efecte i 221 amb l’efecte en el mateix enquadrament.

El botó de focus als controls del visor permet desactivar-lo i desa la preferència al dispositiu. En desactivar-lo s’allibera el buffer auxiliar; quan es consulta un material sempre s’omet el filtre per conservar les fitxes nítides. Si el dispositiu no admet el buffer necessari, el visor continua sense aquest efecte. Els comptadors de rendiment sumen els dos passos quan està actiu, sense presentar el triangle final com si fos tota l’escena.

La interfície conserva transicions de 220 ms, els botons de mirada duren 420 ms i els acostaments i la finestra 820 ms. Les carpetes i la capsa triguen 1.820 ms a obrir-se i 1.480 ms a tornar. Els arxivadors triguen 2.050 ms a obrir-se i 1.660 ms a tornar, més 220 ms per recuperar el recolzament del grup. Es respecta el moviment reduït.

`node tools/check-desk-collisions.cjs` comprova 100 posicions de cadascun dels nou materials contra els obstacles de l’escena i revisa l’enquadrament durant el transport. Prova també el clic interior, el gir amb ratolí i dit, el tancament exterior i el retorn de la càmera. `node tools/check-desk-life.cjs` inclou una làmina d’1 mm interposada mentre la mosca ja vola.

`node tools/check-desk-corner.cjs` comprova el zoom sense inclinar ni desplaçar la cadira, els límits i el retorn del zoom després de llegir, l’acabat suau, la vista zenital, les descàrregues lentes i fallides, la pols, el jardí, les fulles, els controls físics, els nou recursos, les mostres, les maquetes, el tema, V4V i el mòbil. `node tools/check-desk-life.cjs` simula el mòdul real amb una llavor de prova: comprova l’autonomia, les rutes variades, les passejades adherides a superfícies, el biaix ocasional, la distància ampliada, el moviment reduït i la pausa.

`node tools/check-desk-finish.cjs` comprova materials mats, etiquetes il·luminades, silenci sobre el test, dring variable i fluix, el botó de silenci, foscor nocturna i llum natural de dia. Compara també el centre i els marges amb el filtre activat/desactivat i el nombre de crides. La lectura de píxels és només a la resposta injectada de prova, mai al monitor de rendiment públic. Les captures queden a `output/desk-finish/`. `node tools/check-desk-loading-audio.cjs` comprova la compatibilitat de l’ambient compartit a la ruta arxivada. `node tools/check.cjs` cobreix la portada. No es comprova el desplegament remot.

`node tools/check-desk-chime.cjs` comprova amb raigs i àudio natius que cinc contactes ràpids en cinc fulles agrupades creen cinc veus superposades del mateix buffer. Valida els tons aguts, el nivell del senyal, l’absència de repetició mentre es roman dins d’una fulla i el retorn en tornar-hi, el silenci del test i la cancel·lació de veus actives i pendents. La prova de vida comprova també les ales plegades caminant/en repòs i obertes en vol.

`node tools/check-desk-corner-light.cjs` comprova el rellotge català amb un navegador en una altra zona horària, els selectors, la barra d’hora, la persistència de la prova manual davant el pas del temps i el retorn automàtic. Compara matí/tarda/nit, l’alçada solar estacional, les ombres reals de planta/llapis i el senyal de pols amb i sense sol directe. La prova local de novembre a les 10 dona aproximadament 2,2 vegades més senyal de pols amb sol directe, al mateix mapa d’ombres. Les captures i lectures de píxels són només de prova. També valida el quadre en 320 px amb tema fosc i en una pantalla horitzontal curta. `check-desk-daylight.cjs` comprova que el valor d’orientació per defecte i els controls de l’escena arxivada continuen funcionant.

Validació del 28/11/2026: passen les proves de la vista actual (`corner`, `finish` i `corner-light`). El càlcul solar amb l’orientació per defecte s’ha comparat amb el del commit anterior en 2.928 moments de l’any, amb resultats idèntics. La prova extensa arxivada passa les comprovacions de llum, estacions, tema i primera lectura, però s’atura esperant l’obertura posterior de Plec amb moviment activat. També s’ha reproduït amb activació per teclat; no s’ha modificat l’escena arxivada per aquesta incidència. Aquesta obertura queda pendent d’investigació separada.

## Rutes i analítica

El motor conserva el directori `escriptori-v2/`; l’entrada és `escriptori/index.html`. `room.js` construeix el racó, `seated-look.js` fixa l’exploració, `scene.js` coordina material i càmera, `life.js` gestiona fulles i mosca, i `garden.js` i `patina.js` donen profunditat i acabat. `assets/desk/corner-loading.json` compta els recursos d’arrencada; `tools/prepare-desk-loading.cjs` el regenera juntament amb l’índex de l’escena arxivada.

La vista principal envia `v4_*`, amb `interficie: escriptori-raco` i etiqueta `escriptori-raco`. L’arxivada conserva `v2_*`. Només es compten accions explícites sobre recursos, controls i gestos complets de mirada. No s’envien trajectes del punter, vols ni impactes de fulles. Les proves i el desenvolupament local bloquegen tota l’analítica externa.

El quadre d’hora envia `v4_obre_llum_solar` en obrir-lo i `v4_llum_solar` amb mode manual/automàtic en completar una tria. Arrossegar el regulador actualitza la llum durant el gest, però no genera un esdeveniment analític per cada posició intermèdia.
