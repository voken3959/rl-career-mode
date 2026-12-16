/* Road To Pro — language layer (English, French, Spanish, Portuguese (BR), Arabic).
 * Loaded by shell.js on every page that uses the shared shell.
 * English is the default and changes nothing on the page.
 * No network requests: all strings live in this file.
 * Public API: window.RTPI18N = { lang(), setLang(code), t(key, vars), languages }
 */
(function () {
  'use strict';

  if (typeof window === 'undefined' || typeof document === 'undefined') return;
  if (window.RTPI18N && window.RTPI18N.__ready) return;

  var LANGS = ['en', 'fr', 'es', 'pt-BR', 'ar'];
  var STORE_KEY = 'rtp-lang';
  var LANG_INDEX = { fr: 0, es: 1, 'pt-BR': 2, ar: 3 };
  var NAMES = { en: 'English', fr: 'Français', es: 'Español', 'pt-BR': 'Português (BR)', ar: 'العربية' };
  var CHROME_LABEL = { en: 'Language', fr: 'Langue', es: 'Idioma', 'pt-BR': 'Idioma', ar: 'اللغة' };

  /* Table format: English source text -> [fr, es, pt-BR, ar]. */
  var TABLE = {
    /* ---------- shared navigation and common words ---------- */
    "Home": ["Accueil", "Inicio", "Início", "الرئيسية"],
    "Tournaments": ["Tournois", "Torneos", "Torneios", "البطولات"],
    "Rankings": ["Classements", "Clasificación", "Classificação", "التصنيفات"],
    "Stats": ["Stats", "Estadísticas", "Estatísticas", "الإحصائيات"],
    "Season": ["Saison", "Temporada", "Temporada", "الموسم"],
    "Database": ["Base de données", "Base de datos", "Banco de dados", "قاعدة البيانات"],
    "Simulator": ["Simulateur", "Simulador", "Simulador", "المحاكي"],
    "Following": ["Suivis", "Siguiendo", "Seguindo", "المتابعة"],
    "More": ["Plus", "Más", "Mais", "المزيد"],
    "All pages": ["Toutes les pages", "Todas las páginas", "Todas as páginas", "كل الصفحات"],
    "Close menu": ["Fermer le menu", "Cerrar el menú", "Fechar o menu", "إغلاق القائمة"],
    "Press Esc to close.": ["Appuyez sur Échap pour fermer.", "Pulsa Esc para cerrar.", "Pressione Esc para fechar.", "اضغط Esc للإغلاق."],
    "Skip to content": ["Aller au contenu", "Saltar al contenido", "Pular para o conteúdo", "تخطَّ إلى المحتوى"],
    "Main navigation": ["Navigation principale", "Navegación principal", "Navegação principal", "التنقل الرئيسي"],
    "Language": ["Langue", "Idioma", "Idioma", "اللغة"],
    "Explore": ["Explorer", "Explorar", "Explorar", "استكشف"],
    "Data": ["Données", "Datos", "Dados", "البيانات"],
    "Events": ["Événements", "Eventos", "Eventos", "الأحداث"],
    "Event": ["Événement", "Evento", "Evento", "الحدث"],
    "Matches": ["Matchs", "Partidos", "Partidas", "المباريات"],
    "Teams": ["Équipes", "Equipos", "Equipes", "الفرق"],
    "Champions": ["Champions", "Campeones", "Campeões", "الأبطال"],
    "Players": ["Joueurs", "Jugadores", "Jogadores", "اللاعبون"],
    "Player": ["Joueur", "Jugador", "Jogador", "اللاعب"],
    "Pros": ["Pros", "Pros", "Pros", "المحترفون"],
    "Clubs": ["Clubs", "Clubes", "Clubes", "الأندية"],
    "Regions": ["Régions", "Regiones", "Regiões", "المناطق"],
    "Region": ["Région", "Región", "Região", "المنطقة"],
    "Role": ["Rôle", "Rol", "Função", "الدور"],
    "Games": ["Parties", "Partidas", "Jogos", "المباريات"],
    "Stage": ["Phase", "Fase", "Fase", "المرحلة"],
    "Leader": ["Leader", "Líder", "Líder", "المتصدر"],
    "Points": ["Points", "Puntos", "Pontos", "النقاط"],
    "Team": ["Équipe", "Equipo", "Equipe", "الفريق"],
    "Series": ["Séries", "Series", "Séries", "السلاسل"],
    "Date": ["Date", "Fecha", "Data", "التاريخ"],
    "Winner": ["Vainqueur", "Ganador", "Vencedor", "الفائز"],
    "Champion": ["Champion", "Campeón", "Campeão", "البطل"],
    "Upcoming": ["À venir", "Próximo", "Em breve", "قادم"],
    "Live": ["En direct", "En vivo", "Ao vivo", "مباشر"],
    "Completed": ["Terminé", "Finalizado", "Concluído", "مكتمل"],
    "All": ["Tous", "Todos", "Todos", "الكل"],
    "All regions": ["Toutes les régions", "Todas las regiones", "Todas as regiões", "كل المناطق"],
    "All roles": ["Tous les rôles", "Todos los roles", "Todas as funções", "كل الأدوار"],
    "All seasons": ["Toutes les saisons", "Todas las temporadas", "Todas as temporadas", "كل المواسم"],
    "All teams": ["Toutes les équipes", "Todos los equipos", "Todas as equipes", "كل الفرق"],
    "Any games": ["Tous les matchs", "Cualquier cantidad", "Qualquer quantidade", "أي عدد"],
    "Reset filters": ["Réinitialiser les filtres", "Restablecer filtros", "Limpar filtros", "إعادة ضبط المرشحات"],
    "Clear filters": ["Effacer les filtres", "Borrar filtros", "Limpar filtros", "مسح المرشحات"],
    "Reset": ["Réinitialiser", "Restablecer", "Limpar", "إعادة ضبط"],
    "Loading…": ["Chargement…", "Cargando…", "Carregando…", "جارٍ التحميل…"],
    "Loading": ["Chargement", "Cargando", "Carregando", "جارٍ التحميل"],
    "Loading events…": ["Chargement des événements…", "Cargando eventos…", "Carregando eventos…", "جارٍ تحميل الأحداث…"],
    "Loading results…": ["Chargement des résultats…", "Cargando resultados…", "Carregando resultados…", "جارٍ تحميل النتائج…"],
    "Loading team data…": ["Chargement des données d'équipe…", "Cargando datos del equipo…", "Carregando dados da equipe…", "جارٍ تحميل بيانات الفريق…"],
    "Loading the bracket…": ["Chargement du tableau…", "Cargando el cuadro…", "Carregando a chave…", "جارٍ تحميل الجدول…"],
    "Try again": ["Réessayer", "Reintentar", "Tentar novamente", "حاول مرة أخرى"],
    "Retry": ["Réessayer", "Reintentar", "Tentar novamente", "إعادة المحاولة"],
    "Close": ["Fermer", "Cerrar", "Fechar", "إغلاق"],
    "Remove": ["Retirer", "Quitar", "Remover", "إزالة"],
    "Follow": ["Suivre", "Seguir", "Seguir", "تابع"],
    "Search": ["Rechercher", "Buscar", "Pesquisar", "بحث"],
    "Export CSV": ["Exporter en CSV", "Exportar CSV", "Exportar CSV", "تصدير CSV"],
    "Compare": ["Comparer", "Comparar", "Comparar", "مقارنة"],
    "Unknown": ["Inconnu", "Desconocido", "Desconhecido", "غير معروف"],
    "Updated": ["Mis à jour", "Actualizado", "Atualizado", "آخر تحديث"],
    "Source": ["Source", "Fuente", "Fonte", "المصدر"],

    /* ---------- home page ---------- */
    "Every Rocket League tournament.": ["Tous les tournois Rocket League.", "Todos los torneos de Rocket League.", "Todos os torneios de Rocket League.", "كل بطولات روكيت ليغ."],
    "Browse tournaments": ["Parcourir les tournois", "Ver torneos", "Ver torneios", "استعرض البطولات"],
    "Power rankings": ["Classement de forme", "Clasificación de forma", "Ranking de forma", "تصنيف القوة"],
    "Data from BLAST.tv and Wikipedia. A blank value means the source does not publish it.": ["Données de BLAST.tv et Wikipédia. Une valeur vide signifie que la source ne la publie pas.", "Datos de BLAST.tv y Wikipedia. Un valor vacío significa que la fuente no lo publica.", "Dados de BLAST.tv e Wikipédia. Um valor em branco significa que a fonte não o publica.", "البيانات من BLAST.tv وويكيبيديا. القيمة الفارغة تعني أن المصدر لا ينشرها."],
    "Live, next and recent": ["En direct, à venir et récents", "En vivo, próximos y recientes", "Ao vivo, próximos e recentes", "مباشر والقادم والأحدث"],
    "All events →": ["Tous les événements →", "Todos los eventos →", "Todos os eventos →", "كل الأحداث →"],
    "Latest champions": ["Derniers champions", "Últimos campeones", "Últimos campeões", "آخر الأبطال"],
    "Every result →": ["Tous les résultats →", "Todos los resultados →", "Todos os resultados →", "كل النتائج →"],
    "The scene": ["La scène", "El panorama", "O cenário", "المشهد"],
    "Events, teams, players and numbers": ["Événements, équipes, joueurs et chiffres", "Eventos, equipos, jugadores y cifras", "Eventos, equipes, jogadores e números", "أحداث وفرق ولاعبون وأرقام"],
    "Every event with prize pool, teams, standings and match results.": ["Chaque événement avec sa dotation, ses équipes, son classement et les résultats des matchs.", "Cada evento con su premio, equipos, clasificación y resultados de partidos.", "Cada evento com premiação, equipes, classificação e resultados das partidas.", "كل حدث مع مجموع الجوائز والفرق والترتيب ونتائج المباريات."],
    "Open events →": ["Voir les événements →", "Ver eventos →", "Ver eventos →", "استعرض الأحداث →"],
    "Team order from match results and Elo.": ["Classement des équipes selon les résultats des matchs et l'Elo.", "Orden de equipos según resultados y Elo.", "Ordem das equipes por resultados e Elo.", "ترتيب الفرق حسب نتائج المباريات وتقييم Elo."],
    "See the ranking →": ["Voir le classement →", "Ver la clasificación →", "Ver a classificação →", "شاهد التصنيف →"],
    "Stats centre": ["Centre de stats", "Centro de estadísticas", "Central de estatísticas", "مركز الإحصائيات"],
    "Series records, game scores and team form.": ["Records de séries, scores des matchs et forme des équipes.", "Récords de series, marcadores y forma de los equipos.", "Recordes de séries, placares e forma das equipes.", "أرقام السلاسل ونتائج المباريات ومستوى الفرق."],
    "Open stats →": ["Ouvrir les stats →", "Ver estadísticas →", "Abrir estatísticas →", "افتح الإحصائيات →"],
    "Season points": ["Points de saison", "Puntos de temporada", "Pontos da temporada", "نقاط الموسم"],
    "RLCS points per team through the season.": ["Points RLCS par équipe tout au long de la saison.", "Puntos RLCS por equipo durante la temporada.", "Pontos RLCS por equipe ao longo da temporada.", "نقاط RLCS لكل فريق خلال الموسم."],
    "Open season →": ["Ouvrir la saison →", "Ver temporada →", "Abrir temporada →", "افتح الموسم →"],
    "Pro database": ["Base de joueurs pro", "Base de datos pro", "Banco de dados pro", "قاعدة بيانات المحترفين"],
    "Every RLCS pro with team history, roles and ratings.": ["Chaque pro RLCS avec son historique d'équipes, ses rôles et ses notes.", "Cada pro de RLCS con su historial de equipos, roles y valoraciones.", "Cada pro de RLCS com histórico de equipes, funções e notas.", "كل محترف في RLCS مع تاريخه مع الفرق وأدواره وتقييماته."],
    "Browse players →": ["Voir les joueurs →", "Ver jugadores →", "Ver jogadores →", "تصفح اللاعبين →"],
    "Your teams, and their next and last series.": ["Vos équipes, et leurs prochaines et dernières séries.", "Tus equipos y sus próximas y últimas series.", "Suas equipes e suas próximas e últimas séries.", "فرقك ومبارياتها القادمة والأخيرة."],
    "Open following →": ["Ouvrir les suivis →", "Ver seguidos →", "Abrir seguindo →", "افتح المتابعة →"],
    "Tools": ["Outils", "Herramientas", "Ferramentas", "الأدوات"],
    "Live scores and simulation": ["Scores en direct et simulation", "Marcadores en vivo y simulación", "Placar ao vivo e simulação", "نتائج مباشرة ومحاكاة"],
    "Run a whole event from its real bracket and see who wins.": ["Lancez tout un événement depuis son vrai tableau et voyez qui gagne.", "Disputa un evento completo desde su cuadro real y mira quién gana.", "Simule um evento inteiro a partir da chave real e veja quem vence.", "شغّل بطولة كاملة من جدولها الحقيقي وشاهد من يفوز."],
    "Open simulator →": ["Ouvrir le simulateur →", "Abrir el simulador →", "Abrir o simulador →", "افتح المحاكي →"],
    "Score reader": ["Lecteur de score", "Lector de marcador", "Leitor de placar", "قارئ النتيجة"],
    "Read the score straight from a stream picture. Beta.": ["Lisez le score directement depuis l'image du stream. Bêta.", "Lee el marcador directamente de la imagen del stream. Beta.", "Leia o placar direto da imagem da transmissão. Beta.", "اقرأ النتيجة مباشرة من صورة البث. نسخة تجريبية."],
    "Try the reader →": ["Essayer le lecteur →", "Probar el lector →", "Testar o leitor →", "جرّب القارئ →"],
    "Pick'ems": ["Pronostics", "Pronósticos", "Palpites", "التوقعات"],
    "Pick the winners for each event. Your picks stay on this device.": ["Choisissez les vainqueurs de chaque événement. Vos choix restent sur cet appareil.", "Elige los ganadores de cada evento. Tus selecciones se quedan en este dispositivo.", "Escolha os vencedores de cada evento. Seus palpites ficam neste dispositivo.", "اختر الفائزين في كل حدث. تبقى اختياراتك على هذا الجهاز."],
    "Make your picks →": ["Faire mes pronostics →", "Hacer mis pronósticos →", "Fazer meus palpites →", "اختر توقعاتك →"],
    "3D match viewer": ["Visionneuse de match 3D", "Visor de partidos 3D", "Visualizador de partida 3D", "عارض المباريات ثلاثي الأبعاد"],
    "Watch a series play out in 3D with trained bots. Heavy files load only when you start it.": ["Regardez une série se jouer en 3D avec des bots entraînés. Les fichiers lourds ne se chargent qu'au démarrage.", "Mira cómo se juega una serie en 3D con bots entrenados. Los archivos pesados solo se cargan al iniciar.", "Assista a uma série em 3D com bots treinados. Os arquivos pesados só carregam quando você inicia.", "شاهد سلسلة تُلعب بتقنية ثلاثية الأبعاد مع روبوتات مدرّبة. الملفات الكبيرة تُحمّل فقط عند البدء."],
    "Open the viewer →": ["Ouvrir la visionneuse →", "Abrir el visor →", "Abrir o visualizador →", "افتح العارض →"],
    "About Road To Pro": ["À propos de Road To Pro", "Acerca de Road To Pro", "Sobre o Road To Pro", "حول Road To Pro"],
    "What this site is and where the numbers come from": ["Ce qu'est ce site et d'où viennent les chiffres", "Qué es este sitio y de dónde salen los datos", "O que é este site e de onde vêm os números", "ما هو هذا الموقع ومن أين تأتي الأرقام"],
    "What can I find on Road To Pro?": ["Que trouve-t-on sur Road To Pro ?", "¿Qué puedo encontrar en Road To Pro?", "O que encontro no Road To Pro?", "ماذا أجد في Road To Pro؟"],
    "Where does the data come from?": ["D'où viennent les données ?", "¿De dónde salen los datos?", "De onde vêm os dados?", "من أين تأتي البيانات؟"],
    "How are the power rankings made?": ["Comment est fait le classement de forme ?", "¿Cómo se hace la clasificación de forma?", "Como o ranking de forma é feito?", "كيف يُحسب تصنيف القوة؟"],
    "How does the simulator work?": ["Comment fonctionne le simulateur ?", "¿Cómo funciona el simulador?", "Como o simulador funciona?", "كيف يعمل المحاكي؟"],
    "Every Rocket League Championship Series event from 2016 to today: brackets, series scores, teams, standings, power rankings, stats and a pro player database.": ["Chaque événement des Rocket League Championship Series depuis 2016 : tableaux, scores des séries, équipes, classements, classement de forme, stats et base de joueurs pros.", "Cada evento de las Rocket League Championship Series desde 2016 hasta hoy: cuadros, marcadores de series, equipos, clasificaciones, ranking de forma, estadísticas y base de jugadores pro.", "Cada evento da Rocket League Championship Series de 2016 até hoje: chaves, placares de séries, equipes, classificações, ranking de forma, estatísticas e banco de jogadores pro.", "كل أحداث Rocket League Championship Series من 2016 حتى اليوم: الجداول ونتائج السلاسل والفرق والترتيب وتصنيف القوة والإحصائيات وقاعدة بيانات اللاعبين المحترفين."],
    "Tournament results and stats come from BLAST.tv and Wikipedia, and Liquipedia is used for announced events. A blank value means the source does not publish it. The footer shows the update date of the data files.": ["Les résultats et stats des tournois viennent de BLAST.tv et Wikipédia, et Liquipedia sert pour les événements annoncés. Une valeur vide signifie que la source ne la publie pas. Le pied de page indique la date de mise à jour des données.", "Los resultados y estadísticas de torneos vienen de BLAST.tv y Wikipedia, y se usa Liquipedia para los eventos anunciados. Un valor vacío significa que la fuente no lo publica. El pie de página muestra la fecha de actualización de los datos.", "Os resultados e estatísticas dos torneios vêm da BLAST.tv e da Wikipédia, e o Liquipedia é usado para eventos anunciados. Um valor em branco significa que a fonte não o publica. O rodapé mostra a data de atualização dos dados.", "تأتي نتائج وإحصائيات البطولات من BLAST.tv وويكيبيديا، وتُستخدم Liquipedia للأحداث المعلنة. القيمة الفارغة تعني أن المصدر لا ينشرها. يعرض التذييل تاريخ تحديث ملفات البيانات."],
    "They are our own Elo form rating from completed series over the last 12 months. They are not an official RLCS ranking.": ["C'est notre propre classement Elo de forme, calculé sur les séries terminées des 12 derniers mois. Ce n'est pas un classement RLCS officiel.", "Es nuestra propia clasificación Elo de forma, calculada con las series terminadas de los últimos 12 meses. No es una clasificación oficial de RLCS.", "É o nosso próprio ranking Elo de forma, calculado com as séries concluídas dos últimos 12 meses. Não é uma classificação oficial da RLCS.", "هو تصنيف Elo الخاص بنا للمستوى، مبني على السلاسل المكتملة خلال آخر 12 شهرًا. وهو ليس تصنيف RLCS الرسمي."],
    "The simulator runs an event from its real bracket, with win odds taken from the two teams' ratings. Open any event on the Simulator page to run it.": ["Le simulateur déroule un événement depuis son vrai tableau, avec des chances de victoire tirées des notes des deux équipes. Ouvrez n'importe quel événement sur la page Simulateur pour le lancer.", "El simulador disputa un evento desde su cuadro real, con probabilidades basadas en las valoraciones de ambos equipos. Abre cualquier evento en la página Simulador para lanzarlo.", "O simulador roda um evento a partir da chave real, com chances de vitória baseadas nas notas das duas equipes. Abra qualquer evento na página Simulador para rodá-lo.", "يشغّل المحاكي الحدث من جدوله الحقيقي، مع فرص فوز مأخوذة من تقييمات الفريقين. افتح أي حدث في صفحة المحاكي لتشغيله."],
    "Live now": ["En direct", "En vivo", "Ao vivo", "مباشر الآن"],
    "Next up": ["À venir", "Próximo", "A seguir", "التالي"],
    "Latest event": ["Dernier événement", "Último evento", "Último evento", "آخر حدث"],
    "Open the event page for details": ["Ouvrir la page de l'événement pour les détails", "Abre la página del evento para ver los detalles", "Abra a página do evento para ver os detalhes", "افتح صفحة الحدث للتفاصيل"],
    "Details on the event page": ["Détails sur la page de l'événement", "Detalles en la página del evento", "Detalhes na página do evento", "التفاصيل في صفحة الحدث"],
    "No live or upcoming event in the data yet.": ["Aucun événement en direct ou à venir dans les données pour le moment.", "Aún no hay eventos en vivo ni próximos en los datos.", "Ainda não há eventos ao vivo ou próximos nos dados.", "لا توجد أحداث مباشرة أو قادمة في البيانات بعد."],
    "See every event": ["Voir tous les événements", "Ver todos los eventos", "Ver todos os eventos", "عرض كل الأحداث"],
    "No finished event with a known champion in the data yet.": ["Aucun événement terminé avec un champion connu dans les données pour le moment.", "Aún no hay eventos finalizados con campeón conocido en los datos.", "Ainda não há eventos concluídos com campeão conhecido nos dados.", "لا توجد أحداث مكتملة ببطل معروف في البيانات بعد."],
    "A fan-made Rocket League tournament site. Every RLCS event, its teams, results, rankings and stats.": ["Site de fan consacré aux tournois Rocket League. Chaque événement RLCS, ses équipes, résultats, classements et stats.", "Sitio hecho por fans sobre torneos de Rocket League. Cada evento de RLCS, sus equipos, resultados, clasificaciones y estadísticas.", "Site feito por fãs sobre torneios de Rocket League. Cada evento de RLCS, suas equipes, resultados, classificações e estatísticas.", "موقع من صنع المعجبين لبطولات روكيت ليغ. كل أحداث RLCS وفرقها ونتائجها وتصنيفاتها وإحصائياتها."],
    "Not affiliated with Psyonix or Epic Games. Team names and marks belong to their owners.": ["Sans affiliation avec Psyonix ou Epic Games. Les noms et logos des équipes appartiennent à leurs propriétaires.", "Sin afiliación con Psyonix ni Epic Games. Los nombres y logotipos de los equipos pertenecen a sus dueños.", "Sem afiliação com Psyonix ou Epic Games. Nomes e logotipos das equipes pertencem aos seus donos.", "غير تابع لـ Psyonix أو Epic Games. أسماء الفرق وشعاراتها ملك لأصحابها."],

    /* ---------- tournament list and event page ---------- */
    "RLCS · 2016 → today": ["RLCS · 2016 → aujourd'hui", "RLCS · 2016 → hoy", "RLCS · 2016 → hoje", "RLCS · 2016 → حتى اليوم"],
    "RLCS data pages": ["Pages de données RLCS", "Páginas de datos RLCS", "Páginas de dados RLCS", "صفحات بيانات RLCS"],
    "Upcoming tournaments": ["Tournois à venir", "Próximos torneos", "Próximos torneios", "البطولات القادمة"],
    "Live & upcoming": ["En direct et à venir", "En vivo y próximos", "Ao vivo e próximos", "مباشر وقادم"],
    "On start.gg": ["Sur start.gg", "En start.gg", "No start.gg", "على start.gg"],
    "Open on start.gg": ["Ouvrir sur start.gg", "Abrir en start.gg", "Abrir no start.gg", "افتح على start.gg"],
    "Today": ["Aujourd'hui", "Hoy", "Hoje", "اليوم"],
    "Tomorrow": ["Demain", "Mañana", "Amanhã", "غدًا"],
    "Online": ["En ligne", "En línea", "Online", "عبر الإنترنت"],
    "Live scores and open brackets from start.gg. Times are your local time.": ["Scores en direct et tableaux ouverts depuis start.gg. Les heures sont dans votre heure locale.", "Marcadores en vivo y cuadros abiertos desde start.gg. Las horas están en tu hora local.", "Placares ao vivo e chaves abertas do start.gg. Os horários estão no seu fuso local.", "نتائج مباشرة وجداول مفتوحة من start.gg. الأوقات بتوقيتك المحلي."],
    "Search event, team or city": ["Rechercher un événement, une équipe ou une ville", "Buscar evento, equipo o ciudad", "Pesquisar evento, equipe ou cidade", "ابحث عن حدث أو فريق أو مدينة"],
    "Search tournaments": ["Rechercher des tournois", "Buscar torneos", "Pesquisar torneios", "بحث في البطولات"],
    "Spoilers hidden": ["Spoilers masqués", "Spoilers ocultos", "Spoilers ocultos", "الحرق محجوب"],
    "Hide spoilers": ["Masquer les spoilers", "Ocultar spoilers", "Ocultar spoilers", "إخفاء الحرق"],
    "Show spoilers": ["Afficher les spoilers", "Mostrar spoilers", "Mostrar spoilers", "إظهار الحرق"],
    "Reveal winner": ["Afficher le vainqueur", "Revelar ganador", "Revelar vencedor", "إظهار الفائز"],
    "Reveal champions": ["Afficher les champions", "Revelar campeones", "Revelar campeões", "إظهار الأبطال"],
    "Champions are hidden": ["Les champions sont masqués", "Los campeones están ocultos", "Os campeões estão ocultos", "الأبطال محجوبون"],
    "No champions are published yet.": ["Aucun champion publié pour le moment.", "Aún no hay campeones publicados.", "Nenhum campeão publicado ainda.", "لم يُنشر أي بطل بعد."],
    "No winner yet.": ["Pas encore de vainqueur.", "Aún no hay ganador.", "Ainda sem vencedor.", "لا فائز بعد."],
    "No match data": ["Aucune donnée de match", "Sin datos de partido", "Sem dados de partida", "لا توجد بيانات مباراة"],
    "No tournament matches those filters.": ["Aucun tournoi ne correspond à ces filtres.", "Ningún torneo coincide con esos filtros.", "Nenhum torneio corresponde a esses filtros.", "لا توجد بطولة تطابق هذه المرشحات."],
    "No decided event matches those filters.": ["Aucun événement terminé ne correspond à ces filtres.", "Ningún evento decidido coincide con esos filtros.", "Nenhum evento decidido corresponde a esses filtros.", "لا يوجد حدث محسوم يطابق هذه المرشحات."],
    "Live scores update every few seconds": ["Les scores en direct se mettent à jour toutes les quelques secondes", "Los marcadores en vivo se actualizan cada pocos segundos", "O placar ao vivo é atualizado a cada poucos segundos", "تُحدَّث النتائج المباشرة كل بضع ثوانٍ"],
    "Try the score reader (beta)": ["Essayer le lecteur de score (bêta)", "Probar el lector de marcador (beta)", "Testar o leitor de placar (beta)", "جرّب قارئ النتيجة (تجريبي)"],
    "Overview": ["Vue d'ensemble", "Resumen", "Visão geral", "نظرة عامة"],
    "Bracket": ["Tableau", "Cuadro", "Chave", "الجدول"],
    "Standings": ["Classement", "Clasificación", "Classificação", "الترتيب"],
    "Finishes": ["Places finales", "Posiciones finales", "Colocações finais", "المراكز النهائية"],
    "Preview": ["Aperçu", "Vista previa", "Prévia", "معاينة"],
    "Prize pool": ["Dotation", "Premio", "Premiação", "مجموع الجوائز"],
    "Location": ["Lieu", "Ubicación", "Localização", "المكان"],
    "Dates": ["Dates", "Fechas", "Datas", "التواريخ"],
    "FAQ": ["FAQ", "Preguntas frecuentes", "Perguntas frequentes", "الأسئلة الشائعة"],
    "Filter by event type": ["Filtrer par type d'événement", "Filtrar por tipo de evento", "Filtrar por tipo de evento", "تصفية حسب نوع الحدث"],
    "Tournament view": ["Vue tournois", "Vista de torneos", "Visualização de torneios", "عرض البطولات"],
    "Match details": ["Détails du match", "Detalles del partido", "Detalhes da partida", "تفاصيل المباراة"],
    "Live OCR score": ["Score OCR en direct", "Marcador OCR en vivo", "Placar OCR ao vivo", "نتيجة OCR المباشرة"],

    /* ---------- rankings ---------- */
    "Search team or last event": ["Rechercher une équipe ou un événement", "Buscar equipo o último evento", "Pesquisar equipe ou último evento", "ابحث عن فريق أو آخر حدث"],
    "Search teams": ["Rechercher une équipe", "Buscar equipos", "Pesquisar equipes", "بحث عن الفرق"],
    "Last 12 months": ["12 derniers mois", "Últimos 12 meses", "Últimos 12 meses", "آخر 12 شهرًا"],
    "Filter by region": ["Filtrer par région", "Filtrar por región", "Filtrar por região", "تصفية حسب المنطقة"],
    "Rank": ["Rang", "Puesto", "Posição", "المركز"],
    "Move": ["Évolution", "Cambio", "Variação", "الحركة"],
    "Record": ["Bilan", "Balance", "Registro", "السجل"],
    "Last event": ["Dernier événement", "Último evento", "Último evento", "آخر حدث"],
    "How this works": ["Comment ça marche", "Cómo funciona", "Como funciona", "كيف يعمل"],
    "1500 start": ["Départ à 1500", "Inicio en 1500", "Início em 1500", "البداية 1500"],
    "K = 24, with a margin bonus": ["K = 24, avec bonus de marge", "K = 24, con bonus por margen", "K = 24, com bônus de margem", "K = 24 مع مكافأة للفارق"],
    "12-month window": ["Fenêtre de 12 mois", "Ventana de 12 meses", "Janela de 12 meses", "نافذة 12 شهرًا"],
    "5 series minimum": ["5 séries minimum", "Mínimo 5 series", "Mínimo de 5 séries", "5 سلاسل كحد أدنى"],
    "Move and trend": ["Évolution et tendance", "Cambio y tendencia", "Variação e tendência", "الحركة والاتجاه"],
    "No team matches those filters.": ["Aucune équipe ne correspond à ces filtres.", "Ningún equipo coincide con esos filtros.", "Nenhuma equipe corresponde a esses filtros.", "لا يوجد فريق يطابق هذه المرشحات."],
    "No ranked teams": ["Aucune équipe classée", "No hay equipos clasificados", "Nenhuma equipe classificada", "لا فرق مصنفة"],

    /* ---------- stats and season ---------- */
    "With stats": ["Avec stats", "Con estadísticas", "Com estatísticas", "مع إحصائيات"],
    "RLCS · career numbers": ["RLCS · statistiques de carrière", "RLCS · números de carrera", "RLCS · números de carreira", "RLCS · أرقام المسيرة"],
    "Stats views": ["Vues des stats", "Vistas de estadísticas", "Visualizações de estatísticas", "عروض الإحصائيات"],
    "Series & scorelines": ["Séries et scores", "Series y marcadores", "Séries e placares", "السلاسل والنتائج"],
    "Search player, team or country": ["Rechercher un joueur, une équipe ou un pays", "Buscar jugador, equipo o país", "Pesquisar jogador, equipe ou país", "ابحث عن لاعب أو فريق أو بلد"],
    "Search players": ["Rechercher des joueurs", "Buscar jugadores", "Pesquisar jogadores", "بحث عن اللاعبين"],
    "Search stats": ["Rechercher des stats", "Buscar estadísticas", "Pesquisar estatísticas", "بحث في الإحصائيات"],
    "Filter by role": ["Filtrer par rôle", "Filtrar por rol", "Filtrar por função", "تصفية حسب الدور"],
    "Minimum games": ["Matchs minimum", "Mínimo de partidas", "Mínimo de jogos", "الحد الأدنى للمباريات"],
    "Career stats": ["Stats de carrière", "Estadísticas de carrera", "Estatísticas de carreira", "إحصائيات المسيرة"],
    "No one matches those filters.": ["Personne ne correspond à ces filtres.", "Nadie coincide con esos filtros.", "Ninguém corresponde a esses filtros.", "لا أحد يطابق هذه المرشحات."],
    "Filter series by season": ["Filtrer les séries par saison", "Filtrar series por temporada", "Filtrar séries por temporada", "تصفية السلاسل حسب الموسم"],
    "Filter series by region": ["Filtrer les séries par région", "Filtrar series por región", "Filtrar séries por região", "تصفية السلاسل حسب المنطقة"],
    "Filter series by team": ["Filtrer les séries par équipe", "Filtrar series por equipo", "Filtrar séries por equipe", "تصفية السلاسل حسب الفريق"],
    "Loading series data…": ["Chargement des séries…", "Cargando datos de series…", "Carregando dados das séries…", "جارٍ تحميل بيانات السلاسل…"],
    "The series data did not load.": ["Les données des séries ne se sont pas chargées.", "Los datos de series no se cargaron.", "Os dados das séries não carregaram.", "لم تُحمَّل بيانات السلاسل."],
    "Check your connection and try again.": ["Vérifiez votre connexion et réessayez.", "Comprueba tu conexión e inténtalo de nuevo.", "Verifique sua conexão e tente novamente.", "تحقق من اتصالك وحاول مرة أخرى."],
    "Scoreline distribution": ["Répartition des scores", "Distribución de marcadores", "Distribuição de placares", "توزيع النتائج"],
    "Winner games to loser games. A clean sweep is 3–0 or 4–0.": ["Parties du vainqueur contre parties du perdant. Un sweep est un 3–0 ou 4–0.", "Partidas del ganador frente a las del perdedor. Una barrida es un 3–0 o 4–0.", "Partidas do vencedor contra as do perdedor. Uma varrida é 3–0 ou 4–0.", "جولات الفائز مقابل جولات الخاسر. الاكتساح هو 3–0 أو 4–0."],
    "Series score distribution": ["Répartition des scores de série", "Distribución de marcadores de series", "Distribuição de placares das séries", "توزيع نتائج السلاسل"],
    "Score (W–L)": ["Score (V–D)", "Marcador (G–P)", "Placar (V–D)", "النتيجة (ف–خ)"],
    "Share": ["Part", "Proporción", "Participação", "الحصة"],
    "Team records": ["Records des équipes", "Récords de equipos", "Recordes das equipes", "سجلات الفرق"],
    "Rank by": ["Classer par", "Ordenar por", "Ordenar por", "ترتيب حسب"],
    "Rank teams by": ["Classer les équipes par", "Ordenar equipos por", "Ordenar equipes por", "ترتيب الفرق حسب"],
    "Win rate": ["Taux de victoire", "% de victorias", "Taxa de vitória", "نسبة الفوز"],
    "Series wins": ["Séries gagnées", "Series ganadas", "Séries vencidas", "سلاسل فائزة"],
    "Clean sweeps": ["Sweeps", "Barridas", "Varridas", "اكتساحات"],
    "Sweeps": ["Sweeps", "Barridas", "Varridas", "اكتساحات"],
    "Last 5": ["5 derniers", "Últimos 5", "Últimos 5", "آخر 5"],
    "Recent series": ["Séries récentes", "Series recientes", "Séries recentes", "السلاسل الأخيرة"],
    "Recent series for the selected team": ["Séries récentes de l'équipe sélectionnée", "Series recientes del equipo seleccionado", "Séries recentes da equipe selecionada", "السلاسل الأخيرة للفريق المحدد"],
    "Opponent": ["Adversaire", "Rival", "Adversário", "الخصم"],
    "Choose a leaderboard": ["Choisir un classement", "Elige una clasificación", "Escolha uma classificação", "اختر جدولًا"],
    "Open on BLAST.tv ↗": ["Ouvrir sur BLAST.tv ↗", "Abrir en BLAST.tv ↗", "Abrir no BLAST.tv ↗", "افتح على BLAST.tv ↗"],
    "Browse every RLCS event →": ["Voir tous les événements RLCS →", "Ver todos los eventos de RLCS →", "Ver todos os eventos de RLCS →", "تصفح كل أحداث RLCS →"],
    "Source: the public BLAST.tv leaderboard. Every row is a team BLAST lists on its leaderboard. Points are never estimated.": ["Source : le classement public BLAST.tv. Chaque ligne est une équipe listée par BLAST. Les points ne sont jamais estimés.", "Fuente: la clasificación pública de BLAST.tv. Cada fila es un equipo que BLAST incluye en su clasificación. Los puntos nunca se estiman.", "Fonte: a classificação pública da BLAST.tv. Cada linha é uma equipe listada pela BLAST. Os pontos nunca são estimados.", "المصدر: جدول BLAST.tv العام. كل صف فريق تدرجه BLAST في جدولها. لا تُقدَّر النقاط أبدًا."],

    /* ---------- database ---------- */
    "Full stats centre →": ["Centre de stats complet →", "Centro de estadísticas completo →", "Central de estatísticas completa →", "مركز الإحصائيات الكامل →"],
    "Following →": ["Suivis →", "Siguiendo →", "Seguindo →", "المتابعة →"],
    "Search name, team, country or tag": ["Rechercher un nom, une équipe, un pays ou un tag", "Buscar nombre, equipo, país o etiqueta", "Pesquisar nome, equipe, país ou tag", "ابحث عن اسم أو فريق أو بلد أو وسم"],
    "Sort by": ["Trier par", "Ordenar por", "Ordenar por", "ترتيب حسب"],
    "Only players with live MMR": ["Seulement les joueurs avec MMR en direct", "Solo jugadores con MMR en vivo", "Somente jogadores com MMR ao vivo", "اللاعبون الذين لديهم MMR مباشر فقط"],
    "View": ["Vue", "Vista", "Visualização", "العرض"],
    "Records": ["Records", "Récords", "Recordes", "السجلات"],
    "No player matches those filters.": ["Aucun joueur ne correspond à ces filtres.", "Ningún jugador coincide con esos filtros.", "Nenhum jogador corresponde a esses filtros.", "لا يوجد لاعب يطابق هذه المرشحات."],
    "Player profile": ["Profil du joueur", "Perfil del jugador", "Perfil do jogador", "ملف اللاعب"],
    "Compare players": ["Comparer des joueurs", "Comparar jugadores", "Comparar jogadores", "مقارنة اللاعبين"],
    "Team suggestions": ["Suggestions d'équipes", "Sugerencias de equipos", "Sugestões de equipes", "اقتراحات الفرق"],
    "Search a team": ["Rechercher une équipe", "Buscar un equipo", "Pesquisar uma equipe", "ابحث عن فريق"],

    /* ---------- simulator ---------- */
    "Simulation settings": ["Paramètres de simulation", "Ajustes de simulación", "Configurações da simulação", "إعدادات المحاكاة"],
    "What-if simulation, not a prediction.": ["Simulation hypothétique, pas une prédiction.", "Simulación hipotética, no una predicción.", "Simulação hipotética, não é uma previsão.", "محاكاة افتراضية وليست توقعًا."],
    "It does not change real results or real scores.": ["Elle ne change ni les vrais résultats ni les vrais scores.", "No cambia los resultados ni los marcadores reales.", "Não altera resultados nem placares reais.", "لا تغيّر النتائج أو النتائج الفعلية."],
    "Run 1,000 simulations": ["Lancer 1 000 simulations", "Simular 1.000 veces", "Simular 1.000 vezes", "تشغيل 1000 محاكاة"],
    "Could not load this bracket": ["Impossible de charger ce tableau", "No se pudo cargar este cuadro", "Não foi possível carregar esta chave", "تعذّر تحميل هذا الجدول"],
    "The bracket data did not load.": ["Les données du tableau ne se sont pas chargées.", "Los datos del cuadro no se cargaron.", "Os dados da chave não carregaram.", "لم تُحمَّل بيانات الجدول."],
    "Back to tournaments": ["Retour aux tournois", "Volver a torneos", "Voltar aos torneios", "العودة إلى البطولات"],
    "Chance to win": ["Chance de victoire", "Probabilidad de ganar", "Chance de vitória", "فرصة الفوز"],
    "1,000 runs": ["1 000 tirages", "1.000 ejecuciones", "1.000 execuções", "1000 محاكاة"],
    "Show all teams": ["Afficher toutes les équipes", "Mostrar todos los equipos", "Mostrar todas as equipes", "عرض كل الفرق"],
    "One sample run": ["Un tirage d'exemple", "Una ejecución de ejemplo", "Uma execução de exemplo", "محاكاة تجريبية واحدة"],
    "Simulate one series instead": ["Simuler une seule série", "Simular una sola serie", "Simular apenas uma série", "محاكاة سلسلة واحدة بدلًا من ذلك"],
    "Team A": ["Équipe A", "Equipo A", "Equipe A", "الفريق أ"],
    "Team B": ["Équipe B", "Equipo B", "Equipe B", "الفريق ب"],
    "Best of": ["Format", "Al mejor de", "Melhor de", "الأفضل من"],
    "Series length": ["Longueur de la série", "Duración de la serie", "Duração da série", "طول السلسلة"],
    "Simulate series": ["Simuler la série", "Simular serie", "Simular série", "محاكاة السلسلة"],
    "Pick two teams, then run the series.": ["Choisissez deux équipes, puis lancez la série.", "Elige dos equipos y luego ejecuta la serie.", "Escolha duas equipes e depois rode a série.", "اختر فريقين ثم شغّل السلسلة."],
    "← All tournaments": ["← Tous les tournois", "← Todos los torneos", "← Todos os torneios", "← كل البطولات"],
    "No ratings": ["Sans note", "Sin valoración", "Sem nota", "بلا تقييم"],

    /* ---------- following ---------- */
    "Your list": ["Votre liste", "Tu lista", "Sua lista", "قائمتك"],
    "Saved in this browser. It does not sync.": ["Enregistré dans ce navigateur. Pas de synchronisation.", "Guardado en este navegador. No se sincroniza.", "Salvo neste navegador. Não sincroniza.", "محفوظ في هذا المتصفح. لا تتم مزامنته."],
    "Your list stays on this device. This page never sends it anywhere.": ["Votre liste reste sur cet appareil. Cette page ne l'envoie nulle part.", "Tu lista se queda en este dispositivo. Esta página nunca la envía a ningún sitio.", "Sua lista fica neste dispositivo. Esta página nunca a envia para lugar algum.", "تبقى قائمتك على هذا الجهاز. لا ترسلها هذه الصفحة إلى أي مكان."],
    "No follows yet": ["Aucun suivi pour le moment", "Aún no sigues a nadie", "Você ainda não segue ninguém", "لا متابعات بعد"],
    "Your list is empty. Open": ["Votre liste est vide. Ouvrez", "Tu lista está vacía. Abre", "Sua lista está vazia. Abra", "قائمتك فارغة. افتح"],
    "and then a team page, or open a player in the": ["puis une page d'équipe, ou ouvrez un joueur dans la", "y luego una página de equipo, o abre un jugador en la", "e depois uma página de equipe, ou abra um jogador no", "ثم صفحة فريق، أو افتح لاعبًا في"],
    "and press": ["et appuyez sur", "y pulsa", "e pressione", "واضغط"],

    /* ---------- score reader and OCR ---------- */
    "← Tournaments": ["← Tournois", "← Torneos", "← Torneios", "← البطولات"],
    "Beta tool · runs in your browser": ["Outil bêta · s'exécute dans votre navigateur", "Herramienta beta · se ejecuta en tu navegador", "Ferramenta beta · roda no seu navegador", "أداة تجريبية · تعمل في متصفحك"],
    "Read a scoreboard": ["Lire un tableau d'affichage", "Leer un marcador", "Ler um placar", "اقرأ لوحة النتيجة"],
    "Choose a video or image": ["Choisir une vidéo ou une image", "Elige un vídeo o una imagen", "Escolha um vídeo ou imagem", "اختر فيديو أو صورة"],
    "Capture screen": ["Capturer l'écran", "Capturar pantalla", "Capturar tela", "التقاط الشاشة"],
    "Stop capture": ["Arrêter la capture", "Detener captura", "Parar captura", "إيقاف الالتقاط"],
    "Drag one box around the scores and the clock.": ["Tracez un cadre autour des scores et du chrono.", "Dibuja un recuadro alrededor de los marcadores y el reloj.", "Desenhe uma caixa ao redor dos placares e do relógio.", "ارسم مربعًا حول النتيجتين والمؤقت."],
    "Read score": ["Lire le score", "Leer marcador", "Ler placar", "قراءة النتيجة"],
    "Cancel": ["Annuler", "Cancelar", "Cancelar", "إلغاء"],
    "Results": ["Résultats", "Resultados", "Resultados", "النتائج"],
    "How to use it": ["Comment l'utiliser", "Cómo usarlo", "Como usar", "طريقة الاستخدام"],
    "Time": ["Temps", "Tiempo", "Tempo", "الوقت"],
    "Score": ["Score", "Marcador", "Placar", "النتيجة"],
    "Timer": ["Chrono", "Reloj", "Relógio", "المؤقت"],
    "OCR text": ["Texte OCR", "Texto OCR", "Texto OCR", "نص OCR"],
    "Confidence": ["Confiance", "Confianza", "Confiança", "الثقة"],
    "Stream OCR": ["OCR de stream", "OCR de stream", "OCR da transmissão", "OCR للبث"],
    "OCR beta": ["OCR bêta", "OCR beta", "OCR beta", "OCR تجريبي"],
    "Feed URL": ["URL du flux", "URL del feed", "URL do feed", "رابط التغذية"],
    "Use feed": ["Utiliser le flux", "Usar feed", "Usar feed", "استخدم التغذية"],
    "Waiting for feed": ["En attente du flux", "Esperando el feed", "Aguardando o feed", "بانتظار التغذية"],
    "Not read yet": ["Pas encore lu", "Aún sin leer", "Ainda não lido", "لم يُقرأ بعد"],
    "No feed loaded": ["Aucun flux chargé", "Ningún feed cargado", "Nenhum feed carregado", "لم تُحمَّل أي تغذية"],
    "No OCR feed yet": ["Pas encore de flux OCR", "Aún no hay feed de OCR", "Ainda não há feed de OCR", "لا توجد تغذية OCR بعد"],
    "Left team": ["Équipe de gauche", "Equipo izquierdo", "Equipe da esquerda", "الفريق الأيسر"],
    "Right team": ["Équipe de droite", "Equipo derecho", "Equipe da direita", "الفريق الأيمن"],
    "Game clock": ["Chrono du match", "Reloj del partido", "Relógio da partida", "مؤقت المباراة"],
    "Official score and results →": ["Score et résultats officiels →", "Marcador y resultados oficiales →", "Placar e resultados oficiais →", "النتيجة والنتائج الرسمية →"],
    /* ---------- static page copy (added after page updates) ---------- */
    "Season finals, regionals, majors and world championships. Open any event for its teams, bracket and every series score.": ["Finales de saison, régionaux, majeurs et championnats du monde. Ouvrez un événement pour ses équipes, son tableau et le score de chaque série.", "Finales de temporada, regionales, majors y campeonatos mundiales. Abre cualquier evento para ver sus equipos, su cuadro y el marcador de cada serie.", "Finais de temporada, regionais, majors e campeonatos mundiais. Abra qualquer evento para ver as equipes, a chave e o placar de cada série.", "نهائيات المواسم والبطولات الإقليمية والبطولات الكبرى وبطولات العالم. افتح أي حدث لرؤية فرقه وجدوله ونتائج كل سلسلة."],
    "Seasons": ["Saisons", "Temporadas", "Temporadas", "المواسم"],
    "Known prize": ["Dotation connue", "Premio conocido", "Premiação conhecida", "الجائزة المعروفة"],
    "Every RLCS event we can source: season finals from 2016, then every regional open, major and world championship. Open an event for its teams, standings and full match results.": ["Chaque événement RLCS que nous pouvons sourcer : les finales de saison depuis 2016, puis chaque open régional, majeur et championnat du monde. Ouvrez un événement pour ses équipes, son classement et tous les résultats des matchs.", "Cada evento de RLCS que podemos documentar: finales de temporada desde 2016 y cada abierto regional, major y campeonato mundial. Abre un evento para ver sus equipos, la clasificación y todos los resultados.", "Cada evento da RLCS que conseguimos documentar: finais de temporada desde 2016 e cada aberto regional, major e campeonato mundial. Abra um evento para ver as equipes, a classificação e todos os resultados das partidas.", "كل حدث RLCS نستطيع توثيقه: نهائيات المواسم منذ 2016، ثم كل بطولة إقليمية مفتوحة والبطولات الكبرى وبطولات العالم. افتح حدثًا لرؤية فرقه وترتيبه وكل نتائج مبارياته."],
    "Tournaments, newest first. Use the column buttons to sort.": ["Tournois, du plus récent au plus ancien. Utilisez les boutons de colonne pour trier.", "Torneos, del más reciente al más antiguo. Usa los botones de columna para ordenar.", "Torneios, do mais recente para o mais antigo. Use os botões das colunas para ordenar.", "البطولات، الأحدث أولًا. استخدم أزرار الأعمدة للترتيب."],
    "Results from late 2021 onward come from the BLAST.tv public event data. The early season finals come from Wikipedia. A blank value means the source does not publish it. Results and scores are never estimated; the live game clock is a rough estimate. Live event scores update every few seconds on this page. The full database is rebuilt every day, so new BLAST events appear when they are announced.": ["Les résultats depuis fin 2021 viennent des données publiques d'événements de BLAST.tv. Les premières finales de saison viennent de Wikipédia. Une valeur vide signifie que la source ne la publie pas. Les résultats et scores ne sont jamais estimés ; l'horloge de match en direct est une estimation approximative. Les scores des événements en direct se mettent à jour toutes les quelques secondes sur cette page. La base complète est reconstruite chaque jour, les nouveaux événements BLAST apparaissent donc dès leur annonce.", "Los resultados desde finales de 2021 proceden de los datos públicos de eventos de BLAST.tv. Las primeras finales de temporada proceden de Wikipedia. Un valor vacío significa que la fuente no lo publica. Los resultados y marcadores nunca se estiman; el reloj en vivo es una estimación aproximada. Los marcadores de eventos en vivo se actualizan cada pocos segundos en esta página. La base completa se reconstruye cada día, así que los nuevos eventos de BLAST aparecen cuando se anuncian.", "Os resultados desde o fim de 2021 vêm dos dados públicos de eventos da BLAST.tv. As primeiras finais de temporada vêm da Wikipédia. Um valor em branco significa que a fonte não o publica. Resultados e placares nunca são estimados; o relógio ao vivo é uma estimativa aproximada. Os placares dos eventos ao vivo são atualizados a cada poucos segundos nesta página. A base completa é reconstruída todos os dias, então novos eventos da BLAST aparecem quando são anunciados.", "النتائج من أواخر 2021 فصاعدًا تأتي من بيانات الأحداث العامة على BLAST.tv. ونهائيات المواسم المبكرة تأتي من ويكيبيديا. القيمة الفارغة تعني أن المصدر لا ينشرها. لا تُقدَّر النتائج أو النقاط أبدًا؛ مؤقت المباراة المباشر تقدير تقريبي. تُحدَّث نتائج الأحداث المباشرة كل بضع ثوانٍ في هذه الصفحة. تُعاد قاعدة البيانات الكاملة بناؤها يوميًا، لذا تظهر أحداث BLAST الجديدة عند الإعلان عنها."],
    "Winners and scores are hidden. Click to show them.": ["Les vainqueurs et les scores sont masqués. Cliquez pour les afficher.", "Los ganadores y marcadores están ocultos. Haz clic para mostrarlos.", "Os vencedores e placares estão ocultos. Clique para mostrá-los.", "الفائزون والنتائج محجوبون. اضغط لإظهارها."],
    "Window": ["Fenêtre", "Ventana", "Janela", "النافذة"],
    "RLCS · last 12 months": ["RLCS · 12 derniers mois", "RLCS · últimos 12 meses", "RLCS · últimos 12 meses", "RLCS · آخر 12 شهرًا"],
    "Our own Elo table from every completed series in the last 12 months. It shows current form from real results. It is not an official RLCS seed.": ["Notre propre tableau Elo à partir de chaque série terminée des 12 derniers mois. Il montre la forme actuelle d'après de vrais résultats. Ce n'est pas une tête de série RLCS officielle.", "Nuestra propia tabla Elo con cada serie completada en los últimos 12 meses. Muestra la forma actual a partir de resultados reales. No es una siembra oficial de RLCS.", "Nossa própria tabela Elo a partir de cada série concluída nos últimos 12 meses. Mostra a forma atual com base em resultados reais. Não é um cabeça de chave oficial da RLCS.", "جدول Elo الخاص بنا من كل سلسلة مكتملة خلال آخر 12 شهرًا. يعرض المستوى الحالي من نتائج حقيقية، وليس تصنيفًا رسميًا لـ RLCS."],
    "Not BLAST's Power Rankings.": ["Pas le Power Rankings de BLAST.", "No es el Power Rankings de BLAST.", "Não é o Power Rankings da BLAST.", "ليس Power Rankings الخاص بـ BLAST."],
    "This page builds its own rating from the match results in our tournament database.": ["Cette page calcule sa propre note à partir des résultats des matchs de notre base de tournois.", "Esta página calcula su propia valoración con los resultados de los partidos de nuestra base de torneos.", "Esta página calcula sua própria nota com os resultados das partidas do nosso banco de torneios.", "تحسب هذه الصفحة تقييمها الخاص من نتائج المباريات في قاعدة بيانات البطولات."],
    "See the source matches →": ["Voir les matchs sources →", "Ver los partidos de origen →", "Ver as partidas de origem →", "عرض المباريات المصدر →"],
    "Every team starts the window at 1500 points.": ["Chaque équipe commence la fenêtre à 1 500 points.", "Cada equipo empieza la ventana con 1500 puntos.", "Cada equipe começa a janela com 1500 pontos.", "يبدأ كل فريق النافذة بـ 1500 نقطة."],
    "A win over a higher-rated team moves it more. A 4–0 win counts for more than a 4–3 win.": ["Une victoire contre une équipe mieux notée le fait plus bouger. Une victoire 4–0 compte plus qu'une victoire 4–3.", "Una victoria ante un equipo mejor valorado le hace subir más. Un 4–0 cuenta más que un 4–3.", "Uma vitória sobre uma equipe melhor avaliada move mais. Um 4–0 conta mais que um 4–3.", "الفوز على فريق أعلى تقييمًا يحرّكه أكثر. الفوز 4–0 يُحتسب أكثر من الفوز 4–3."],
    "Only series from the last 12 months count, so old form drops out.": ["Seules les séries des 12 derniers mois comptent, l'ancienne forme disparaît donc.", "Solo cuentan las series de los últimos 12 meses, así que la forma antigua desaparece.", "Só contam as séries dos últimos 12 meses, então a forma antiga sai.", "تُحتسب فقط السلاسل خلال آخر 12 شهرًا، لذا يختفي المستوى القديم."],
    "A team needs at least 5 completed series to appear. Fewer is too noisy to rank.": ["Une équipe doit avoir au moins 5 séries terminées pour apparaître. Moins que ça est trop bruité pour être classé.", "Un equipo necesita al menos 5 series completadas para aparecer. Menos es demasiado ruido para clasificarlo.", "Uma equipe precisa de pelo menos 5 séries concluídas para aparecer. Menos que isso é ruído demais para classificar.", "يحتاج الفريق إلى 5 سلاسل مكتملة على الأقل ليظهر. الأقل من ذلك تشويش لا يصلح للترتيب."],
    "Move is the rank change over the last 30 days. The line under Elo shows the rating across 8 weekly checkpoints.": ["Évolution est le changement de rang sur les 30 derniers jours. La ligne sous Elo montre la note à 8 points hebdomadaires.", "Cambio es la variación de puesto en los últimos 30 días. La línea bajo Elo muestra la valoración en 8 controles semanales.", "Variação é a mudança de posição nos últimos 30 dias. A linha abaixo de Elo mostra a nota em 8 pontos semanais.", "الحركة هي تغيّر المركز خلال آخر 30 يومًا. الخط تحت Elo يعرض التقييم عبر 8 نقاط أسبوعية."],
    "Ratings use every completed series in our BLAST-sourced match database for the window shown above. Regions come from the regional events each team played in, not from a current roster. Move is the rank change over the last 30 days (NEW means the team was not ranked then). The line under Elo shows the rating at each of the last 8 weekly checkpoints. A 4–0 series counts for more than a 4–3 series. This is our own form guide: it is not an official RLCS ranking and not BLAST's Power Rankings.": ["Les notes utilisent chaque série terminée de notre base de matchs issue de BLAST pour la fenêtre indiquée ci-dessus. Les régions viennent des événements régionaux joués par chaque équipe, pas d'une composition actuelle. Évolution est le changement de rang sur les 30 derniers jours (NEW signifie que l'équipe n'était pas classée à ce moment-là). La ligne sous Elo montre la note à chacun des 8 derniers points hebdomadaires. Une série 4–0 compte plus qu'une série 4–3. C'est notre propre guide de forme : ce n'est ni un classement RLCS officiel ni le Power Rankings de BLAST.", "Las valoraciones usan cada serie completada de nuestra base de partidos de BLAST para la ventana indicada arriba. Las regiones salen de los eventos regionales que jugó cada equipo, no de una plantilla actual. Cambio es la variación de puesto en los últimos 30 días (NEW significa que el equipo no estaba clasificado entonces). La línea bajo Elo muestra la valoración en cada uno de los últimos 8 controles semanales. Una serie 4–0 cuenta más que una 4–3. Es nuestra propia guía de forma: no es una clasificación oficial de RLCS ni el Power Rankings de BLAST.", "As notas usam cada série concluída do nosso banco de partidas da BLAST para a janela mostrada acima. As regiões vêm dos eventos regionais que cada equipe disputou, não de uma escalação atual. Variação é a mudança de posição nos últimos 30 dias (NEW significa que a equipe não estava classificada na época). A linha abaixo de Elo mostra a nota em cada um dos últimos 8 pontos semanais. Uma série 4–0 conta mais que uma 4–3. É o nosso próprio guia de forma: não é uma classificação oficial da RLCS nem o Power Rankings da BLAST.", "تستخدم التقييمات كل سلسلة مكتملة في قاعدة مبارياتنا المأخوذة من BLAST للنافذة أعلاه. تأتي المناطق من الأحداث الإقليمية التي لعبها كل فريق، لا من تشكيلة حالية. الحركة هي تغيّر المركز خلال آخر 30 يومًا (NEW تعني أن الفريق لم يكن مصنفًا حينها). الخط تحت Elo يعرض التقييم عند كل نقطة من آخر 8 نقاط أسبوعية. السلسلة 4–0 تُحتسب أكثر من 4–3. هذا دليل المستوى الخاص بنا: ليس تصنيف RLCS رسميًا وليس Power Rankings الخاص بـ BLAST."],
    "Browse the source matches": ["Parcourir les matchs sources", "Ver los partidos de origen", "Ver as partidas de origem", "تصفّح المباريات المصدر"],
    "Rank change over the last 30 days": ["Variation de rang sur les 30 derniers jours", "Cambio de puesto en los últimos 30 días", "Mudança de posição nos últimos 30 dias", "تغيّر المركز خلال آخر 30 يومًا"],
    "Elo rating. The line shows the last 7 weeks.": ["Note Elo. La ligne montre les 7 dernières semaines.", "Valoración Elo. La línea muestra las últimas 7 semanas.", "Nota Elo. A linha mostra as últimas 7 semanas.", "تقييم Elo. الخط يعرض آخر 7 أسابيع."],
    "NEW": ["NOUVEAU", "NUEVO", "NOVO", "جديد"],
    "Every pro in the database, with the numbers BLAST publishes, plus a series and scoreline explorer built from every completed match. Filter by region, role or games played, then sort by any number.": ["Chaque pro de la base, avec les chiffres publiés par BLAST, plus un explorateur de séries et de scores construit à partir de chaque match terminé. Filtrez par région, rôle ou parties jouées, puis triez par n'importe quel chiffre.", "Cada pro de la base, con las cifras que publica BLAST, además de un explorador de series y marcadores hecho con cada partido completado. Filtra por región, rol o partidas jugadas y ordena por cualquier cifra.", "Cada pro do banco, com os números publicados pela BLAST, além de um explorador de séries e placares feito com cada partida concluída. Filtre por região, função ou jogos disputados e ordene por qualquer número.", "كل محترف في القاعدة مع الأرقام التي تنشرها BLAST، إضافة إلى مستكشف للسلاسل والنتائج مبني على كل مباراة مكتملة. رشّح حسب المنطقة أو الدور أو المباريات، ثم رتّب حسب أي رقم."],
    "BLAST career stats · updated": ["Stats de carrière BLAST · mis à jour", "Estadísticas de carrera BLAST · actualizado", "Estatísticas de carreira BLAST · atualizado", "إحصائيات المسيرة من BLAST · آخر تحديث"],
    "Career totals from BLAST, updated": ["Totaux de carrière de BLAST, mis à jour", "Totales de carrera de BLAST, actualizado", "Totais de carreira da BLAST, atualizado", "إجماليات المسيرة من BLAST، آخر تحديث"],
    ". These are career numbers, not one event. Team rows are built from these player totals. A player with no published stat line shows “Unknown”.": [". Ce sont des chiffres de carrière, pas d'un seul événement. Les lignes d'équipe sont construites à partir de ces totaux de joueurs. Un joueur sans ligne de stats publiée affiche « Inconnu ».", ". Son cifras de carrera, no de un solo evento. Las filas de equipo se construyen con estos totales de jugadores. Un jugador sin línea de estadísticas publicada muestra «Desconocido».", ". São números de carreira, não de um único evento. As linhas de equipe são montadas com esses totais de jogadores. Um jogador sem linha de estatísticas publicada mostra “Desconhecido”.", ". هذه أرقام مسيرة كاملة وليست حدثًا واحدًا. تُبنى صفوف الفرق من إجماليات اللاعبين هذه. اللاعب الذي لا يتوفر له سطر إحصائيات منشور يظهر باسم «غير معروف»."],
    "See the source on BLAST.tv ↗": ["Voir la source sur BLAST.tv ↗", "Ver la fuente en BLAST.tv ↗", "Ver a fonte na BLAST.tv ↗", "شاهد المصدر على BLAST.tv ↗"],
    "Team series records": ["Bilans des séries par équipe", "Récords de series por equipo", "Recordes de séries por equipe", "سجلات السلاسل للفرق"],
    "W–L": ["V–D", "G–P", "V–D", "ف–خ"],
    "Win %": ["% de victoires", "% de victorias", "% de vitórias", "نسبة الفوز %"],
    "Newest first. The score is shown from this team's side.": ["Du plus récent au plus ancien. Le score est montré du point de vue de cette équipe.", "Más recientes primero. El marcador se muestra desde el lado de este equipo.", "Mais recentes primeiro. O placar é mostrado do lado desta equipe.", "الأحدث أولًا. تُعرض النتيجة من منظور هذا الفريق."],
    "Stage and round": ["Phase et tour", "Fase y ronda", "Fase e rodada", "المرحلة والدور"],
    "Career totals": ["Totaux de carrière", "Totales de carrera", "Totais de carreira", "إجماليات المسيرة"],
    "RLCS · Official points": ["RLCS · Points officiels", "RLCS · Puntos oficiales", "RLCS · Pontos oficiais", "RLCS · النقاط الرسمية"],
    "The official RLCS season leaderboard from BLAST.tv. Pick a stage and a region. The line marks the qualifying cut. Points come from BLAST and are never estimated.": ["Le classement officiel de la saison RLCS fourni par BLAST.tv. Choisissez une phase et une région. La ligne marque la limite de qualification. Les points viennent de BLAST et ne sont jamais estimés.", "La clasificación oficial de la temporada de RLCS de BLAST.tv. Elige una fase y una región. La línea marca el corte de clasificación. Los puntos vienen de BLAST y nunca se estiman.", "A classificação oficial da temporada da RLCS fornecida pela BLAST.tv. Escolha uma fase e uma região. A linha marca o corte de classificação. Os pontos vêm da BLAST e nunca são estimados.", "الترتيب الرسمي لموسم RLCS من BLAST.tv. اختر مرحلة ومنطقة. الخط يحدد حد التأهل. النقاط تأتي من BLAST ولا تُقدَّر أبدًا."],
    "Live MMR": ["MMR en direct", "MMR en vivo", "MMR ao vivo", "MMR مباشر"],
    "RLCS 2027 · refreshed every day": ["RLCS 2027 · actualisé chaque jour", "RLCS 2027 · actualizado cada día", "RLCS 2027 · atualizado todo dia", "RLCS 2027 · يُحدَّث كل يوم"],
    "Every pro in the league, with career history, roles, match stats and live ranked MMR. Filter the field, sort any column, open a profile or put two players side by side.": ["Chaque pro de la ligue, avec son historique de carrière, ses rôles, ses stats de match et son MMR classé en direct. Filtrez le tableau, triez n'importe quelle colonne, ouvrez un profil ou mettez deux joueurs côte à côte.", "Cada pro de la liga, con historial de carrera, roles, estadísticas de partido y MMR clasificatorio en vivo. Filtra la tabla, ordena por cualquier columna, abre un perfil o compara dos jugadores lado a lado.", "Cada pro da liga, com histórico de carreira, funções, estatísticas de partida e MMR ranqueado ao vivo. Filtre a tabela, ordene por qualquer coluna, abra um perfil ou coloque dois jogadores lado a lado.", "كل محترف في الدوري مع تاريخ مسيرته وأدواره وإحصائيات مبارياته وMMR المصنّف المباشر. رشّح الجدول ورتّب أي عمود وافتح ملفًا أو قارن لاعبين جنبًا إلى جنب."],
    "Sort: OVR": ["Trier : OVR", "Ordenar: OVR", "Ordenar: OVR", "ترتيب: OVR"],
    "Sort: 2v2 MMR": ["Trier : MMR 2v2", "Ordenar: MMR 2v2", "Ordenar: MMR 2v2", "ترتيب: MMR 2v2"],
    "Sort: 1v1 MMR": ["Trier : MMR 1v1", "Ordenar: MMR 1v1", "Ordenar: MMR 1v1", "ترتيب: MMR 1v1"],
    "Sort: 3v3 MMR": ["Trier : MMR 3v3", "Ordenar: MMR 3v3", "Ordenar: MMR 3v3", "ترتيب: MMR 3v3"],
    "Sort: career win %": ["Trier : % de victoires en carrière", "Ordenar: % de victorias de carrera", "Ordenar: % de vitórias na carreira", "ترتيب: نسبة الفوز في المسيرة %"],
    "Sort: match rating": ["Trier : note de match", "Ordenar: valoración de partido", "Ordenar: nota de partida", "ترتيب: تقييم المباراة"],
    "Sort: seasons played": ["Trier : saisons jouées", "Ordenar: temporadas jugadas", "Ordenar: temporadas jogadas", "ترتيب: المواسم الملعوبة"],
    "Sort: age": ["Trier : âge", "Ordenar: edad", "Ordenar: idade", "ترتيب: العمر"],
    "Sort: name": ["Trier : nom", "Ordenar: nombre", "Ordenar: nome", "ترتيب: الاسم"],
    "Ratings are built from RLCS career results (55%) and live ranked MMR (45%), capped at ±6 points. MMR is read from the Rocket League servers each day. A player with no linked ranked account shows “Unknown”.": ["Les notes sont construites à partir des résultats de carrière RLCS (55 %) et du MMR classé en direct (45 %), avec un plafond de ±6 points. Le MMR est lu sur les serveurs de Rocket League chaque jour. Un joueur sans compte classé lié affiche « Inconnu ».", "Las valoraciones se construyen con resultados de carrera de RLCS (55 %) y MMR clasificatorio en vivo (45 %), con un tope de ±6 puntos. El MMR se lee de los servidores de Rocket League cada día. Un jugador sin cuenta clasificatoria vinculada muestra «Desconocido».", "As notas são construídas com resultados de carreira da RLCS (55%) e MMR ranqueado ao vivo (45%), com limite de ±6 pontos. O MMR é lido dos servidores de Rocket League todos os dias. Um jogador sem conta ranqueada vinculada mostra “Desconhecido”.", "تُبنى التقييمات من نتائج مسيرة RLCS (55%) وMMR المصنّف المباشر (45%)، بحد أقصى ±6 نقاط. يُقرأ MMR من خوادم Rocket League كل يوم. اللاعب بلا حساب مصنّف مرتبط يظهر باسم «غير معروف»."],
    "← Pro database": ["← Base de joueurs pro", "← Base de datos pro", "← Banco de dados pro", "← قاعدة بيانات المحترفين"],
    "Open": ["Ouvrir", "Abrir", "Abrir", "افتح"],
    "Teams and players you want to keep an eye on. Press Follow on any team page, team list or player profile. You can also add upcoming events to your calendar.": ["Les équipes et joueurs que vous voulez suivre. Appuyez sur Suivre sur une page d'équipe, une liste d'équipes ou un profil de joueur. Vous pouvez aussi ajouter les événements à venir à votre calendrier.", "Los equipos y jugadores que quieres seguir de cerca. Pulsa Seguir en cualquier página de equipo, lista de equipos o perfil de jugador. También puedes añadir los próximos eventos a tu calendario.", "As equipes e jogadores que você quer acompanhar. Pressione Seguir em qualquer página de equipe, lista de equipes ou perfil de jogador. Você também pode adicionar os próximos eventos ao seu calendário.", "الفرق واللاعبون الذين تريد متابعتهم. اضغط «تابع» في أي صفحة فريق أو قائمة فرق أو ملف لاعب. يمكنك أيضًا إضافة الأحداث القادمة إلى تقويمك."],
    "Calendar reminders": ["Rappels au calendrier", "Recordatorios de calendario", "Lembretes no calendário", "تذكيرات التقويم"],
    "Your list stays on this device and is never sent anywhere. This page loads no third-party content. Calendar files are built in your browser.": ["Votre liste reste sur cet appareil et n'est jamais envoyée nulle part. Cette page ne charge aucun contenu tiers. Les fichiers de calendrier sont créés dans votre navigateur.", "Tu lista se queda en este dispositivo y nunca se envía a ningún sitio. Esta página no carga contenido de terceros. Los archivos de calendario se crean en tu navegador.", "Sua lista fica neste dispositivo e nunca é enviada a lugar algum. Esta página não carrega conteúdo de terceiros. Os arquivos de calendário são criados no seu navegador.", "تبقى قائمتك على هذا الجهاز ولا تُرسل إلى أي مكان. لا تُحمّل هذه الصفحة أي محتوى من طرف ثالث. تُنشأ ملفات التقويم في متصفحك."],
    "Runs": ["Tirages", "Ejecuciones", "Execuções", "التشغيلات"],
    "RLCS · What-if": ["RLCS · Hypothèse", "RLCS · Hipotético", "RLCS · Hipotético", "RLCS · ماذا لو"],
    "Bracket simulator": ["Simulateur de tableau", "Simulador de cuadro", "Simulador de chave", "محاكي الجدول"],
    "Pick an RLCS event and run the rest of its bracket 1,000 times. Team strength comes from the top three player ratings in our pro database. This is a what-if tool, not an official forecast.": ["Choisissez un événement RLCS et faites tourner le reste de son tableau 1 000 fois. La force d'une équipe vient des notes des trois meilleurs joueurs de notre base pro. C'est un outil hypothétique, pas une prévision officielle.", "Elige un evento de RLCS y simula el resto de su cuadro 1.000 veces. La fuerza de cada equipo sale de las valoraciones de los tres mejores jugadores de nuestra base pro. Es una herramienta hipotética, no un pronóstico oficial.", "Escolha um evento da RLCS e rode o resto da chave dele 1.000 vezes. A força de cada equipe vem das notas dos três melhores jogadores do nosso banco pro. É uma ferramenta hipotética, não uma previsão oficial.", "اختر حدث RLCS وشغّل ما تبقى من جدوله 1000 مرة. قوة الفريق تأتي من تقييمات أفضل ثلاثة لاعبين في قاعدة المحترفين. هذه أداة افتراضية وليست توقعًا رسميًا."],
    "Start from": ["Partir de", "Empezar desde", "Começar de", "ابدأ من"],
    "Now": ["Maintenant", "Ahora", "Agora", "الآن"],
    "The start": ["Le début", "El inicio", "O início", "البداية"],
    "Team strength is the average of the top three OVR ratings in our database. A team with no ratings gets a 50/50 chance and a “No ratings” badge. Map chance = 1 / (1 + 10^((OVR_B − OVR_A) / 24)), clamped to 5–95%; a series is played map by map. Live brackets come from the BLAST.tv public API. If that feed cannot be reached, the bracket is rebuilt from the bundled event database and a note says so above.": ["La force d'une équipe est la moyenne des trois meilleures notes OVR de notre base. Une équipe sans note reçoit 50 % de chances et un badge « Sans note ». Chance par map = 1 / (1 + 10^((OVR_B − OVR_A) / 24)), bornée à 5–95 % ; une série se joue map par map. Les tableaux en direct viennent de l'API publique de BLAST.tv. Si ce flux est injoignable, le tableau est reconstruit depuis la base d'événements intégrée et une note l'indique ci-dessus.", "La fuerza de un equipo es la media de las tres mejores valoraciones OVR de nuestra base. Un equipo sin valoraciones recibe un 50 % de probabilidades y una insignia «Sin valoración». Probabilidad por mapa = 1 / (1 + 10^((OVR_B − OVR_A) / 24)), limitada al 5–95 %; una serie se juega mapa a mapa. Los cuadros en vivo vienen de la API pública de BLAST.tv. Si no se puede acceder a ese feed, el cuadro se reconstruye con la base de eventos incluida y una nota lo indica arriba.", "A força de uma equipe é a média das três melhores notas OVR do nosso banco. Uma equipe sem notas recebe 50% de chance e um selo “Sem notas”. Chance por mapa = 1 / (1 + 10^((OVR_B − OVR_A) / 24)), limitada a 5–95%; uma série é jogada mapa a mapa. As chaves ao vivo vêm da API pública da BLAST.tv. Se esse feed não for acessível, a chave é reconstruída a partir do banco de eventos embutido e uma nota avisa acima.", "قوة الفريق هي متوسط أفضل ثلاثة تقييمات OVR في قاعدتنا. الفريق بلا تقييمات يحصل على فرصة 50% وشارة «بلا تقييم». فرصة الخريطة = 1 / (1 + 10^((OVR_B − OVR_A) / 24))، محصورة بين 5–95%؛ وتُلعب السلسلة خريطة بخريطة. الجداول المباشرة تأتي من واجهة BLAST.tv العامة. إذا تعذّر الوصول إلى هذا المصدر، يُعاد بناء الجدول من قاعدة الأحداث المضمّنة وتظهر ملاحظة بذلك أعلاه."],
    "Pick any two teams and run a best-of series 1,000 times. This uses the same ratings as the bracket simulator.": ["Choisissez deux équipes et lancez une série au meilleur des X 1 000 fois. Cela utilise les mêmes notes que le simulateur de tableau.", "Elige dos equipos y simula una serie al mejor de X 1.000 veces. Usa las mismas valoraciones que el simulador de cuadro.", "Escolha duas equipes e rode uma série melhor de X 1.000 vezes. Usa as mesmas notas do simulador de chave.", "اختر أي فريقين وشغّل سلسلة «الأفضل من» 1000 مرة. يستخدم هذا التقييمات نفسها المستخدمة في محاكي الجدول."],
    "This page is a fan tool. It is not connected to BLAST or Epic Games. The real bracket and results are always on": ["Cette page est un outil de fan. Elle n'est liée ni à BLAST ni à Epic Games. Le vrai tableau et les vrais résultats sont toujours sur", "Esta página es una herramienta de fans. No está conectada con BLAST ni Epic Games. El cuadro y los resultados reales están siempre en", "Esta página é uma ferramenta de fãs. Não tem ligação com a BLAST nem com a Epic Games. A chave e os resultados reais ficam sempre em", "هذه الصفحة أداة من صنع المعجبين. ليست مرتبطة بـ BLAST أو Epic Games. الجدول والنتائج الحقيقية دائمًا على"],
    "Keep every completed match and the current live score": ["Garder chaque match terminé et le score en direct actuel", "Mantener cada partido completado y el marcador en vivo actual", "Manter cada partida concluída e o placar ao vivo atual", "أبقِ كل مباراة مكتملة والنتيجة المباشرة الحالية"],
    "Reset every match and replay the whole bracket": ["Réinitialiser chaque match et rejouer tout le tableau", "Reiniciar cada partido y volver a simular todo el cuadro", "Redefinir cada partida e rejogar toda a chave", "أعد ضبط كل مباراة وأعد تشغيل الجدول كله"],
    "Simulated match results": ["Résultats simulés des matchs", "Resultados simulados de los partidos", "Resultados simulados das partidas", "نتائج المباريات المحاكاة"],
    /* ---------- score reader and OCR ---------- */
    "Upload a clip, or capture the Twitch window. Draw one box around the scoreboard. The page reads the two scores and the clock with OCR and shows a timeline. Video never leaves this device.": ["Importez un extrait ou capturez la fenêtre Twitch. Tracez un cadre autour du tableau d'affichage. La page lit les deux scores et le chrono avec l'OCR et affiche une chronologie. La vidéo ne quitte jamais cet appareil.", "Sube un clip o captura la ventana de Twitch. Dibuja un recuadro alrededor del marcador. La página lee los dos marcadores y el reloj con OCR y muestra una línea de tiempo. El vídeo nunca sale de este dispositivo.", "Envie um clipe ou capture a janela da Twitch. Desenhe uma caixa ao redor do placar. A página lê os dois placares e o relógio com OCR e mostra uma linha do tempo. O vídeo nunca sai deste dispositivo.", "ارفع مقطعًا أو التقط نافذة Twitch. ارسم مربعًا حول لوحة النتيجة. تقرأ الصفحة النتيجتين والمؤقت عبر OCR وتعرض خطًا زمنيًا. لا يغادر الفيديو هذا الجهاز أبدًا."],
    "No file chosen. For Twitch, share that browser tab or window when asked.": ["Aucun fichier choisi. Pour Twitch, partagez cet onglet ou cette fenêtre du navigateur quand on vous le demande.", "Ningún archivo elegido. Para Twitch, comparte esa pestaña o ventana del navegador cuando se te pida.", "Nenhum arquivo escolhido. Para a Twitch, compartilhe essa aba ou janela do navegador quando solicitado.", "لم يُختر ملف. لـ Twitch، شارك علامة التبويب أو النافذة تلك عند الطلب."],
    "Sample every": ["Échantillonner toutes les", "Muestrear cada", "Amostrar a cada", "خذ عينة كل"],
    "seconds": ["secondes", "segundos", "segundos", "ثوانٍ"],
    "OCR readings": ["Lectures OCR", "Lecturas OCR", "Leituras OCR", "قراءات OCR"],
    "For a Twitch stream, press": ["Pour un stream Twitch, appuyez sur", "Para un stream de Twitch, pulsa", "Para uma transmissão da Twitch, pressione", "لبث Twitch، اضغط"],
    "and pick the Twitch tab or window. Keep that window visible.": ["et choisissez l'onglet ou la fenêtre Twitch. Gardez cette fenêtre visible.", "y elige la pestaña o ventana de Twitch. Mantén esa ventana visible.", "e escolha a aba ou janela da Twitch. Mantenha essa janela visível.", "واختر علامة تبويب Twitch أو نافذتها. أبقِ تلك النافذة ظاهرة."],
    "For a recording, choose the video file. It stays on this computer.": ["Pour un enregistrement, choisissez le fichier vidéo. Il reste sur cet ordinateur.", "Para una grabación, elige el archivo de vídeo. Se queda en este ordenador.", "Para uma gravação, escolha o arquivo de vídeo. Ele fica neste computador.", "لتسجيل، اختر ملف الفيديو. يبقى على هذا الحاسوب."],
    "Draw one box around the scores and the clock. The page finds the clock, then reads the score on each side.": ["Tracez un cadre autour des scores et du chrono. La page trouve le chrono, puis lit le score de chaque côté.", "Dibuja un recuadro alrededor de los marcadores y el reloj. La página encuentra el reloj y luego lee el marcador de cada lado.", "Desenhe uma caixa ao redor dos placares e do relógio. A página encontra o relógio e depois lê o placar de cada lado.", "ارسم مربعًا حول النتيجتين والمؤقت. تجد الصفحة المؤقت ثم تقرأ النتيجة على كل جانب."],
    "Set the sample step and press": ["Réglez le pas d'échantillonnage et appuyez sur", "Ajusta el intervalo de muestreo y pulsa", "Defina o intervalo de amostragem e pressione", "اضبط خطوة أخذ العينات واضغط"],
    "OCR can miss numbers during animations, replays and ads. This tool shows the raw text and confidence so you can check each reading. It is a test, not the official score.": ["L'OCR peut manquer des chiffres pendant les animations, les replays et les pubs. Cet outil affiche le texte brut et la confiance pour que vous puissiez vérifier chaque lecture. C'est un test, pas le score officiel.", "El OCR puede perder números durante animaciones, repeticiones y anuncios. Esta herramienta muestra el texto sin procesar y la confianza para que compruebes cada lectura. Es una prueba, no el marcador oficial.", "O OCR pode perder números durante animações, replays e anúncios. Esta ferramenta mostra o texto bruto e a confiança para você conferir cada leitura. É um teste, não o placar oficial.", "قد يفوت OCR بعض الأرقام أثناء الحركات والإعادات والإعلانات. تعرض هذه الأداة النص الخام ودرجة الثقة لتتحقق من كل قراءة. إنها تجربة وليست النتيجة الرسمية."],
    "Scoreboard frame. Drag a box around the scores and the clock.": ["Cadre du tableau d'affichage. Tracez un cadre autour des scores et du chrono.", "Recuadro del marcador. Dibuja un recuadro alrededor de los marcadores y el reloj.", "Quadro do placar. Desenhe uma caixa ao redor dos placares e do relógio.", "إطار لوحة النتيجة. ارسم مربعًا حول النتيجتين والمؤقت."],
    "Beta · stream feed": ["Bêta · flux de stream", "Beta · feed de stream", "Beta · feed da transmissão", "تجريبي · تغذية البث"],
    "beta": ["bêta", "beta", "beta", "تجريبي"],
    "This page shows a score and game clock read from a live Rocket League stream by an OCR worker. It only reads the feed. The page itself does not watch the stream.": ["Cette page affiche un score et un chrono lus par un worker OCR sur un stream Rocket League en direct. Elle lit seulement le flux. La page ne regarde pas le stream elle-même.", "Esta página muestra un marcador y un reloj leídos por un worker OCR de un stream en directo de Rocket League. Solo lee el feed. La página no ve el stream por sí misma.", "Esta página mostra um placar e um relógio lidos por um worker de OCR em uma transmissão ao vivo de Rocket League. Ela só lê o feed. A página não assiste à transmissão por conta própria.", "تعرض هذه الصفحة نتيجة ومؤقت مباراة يقرؤهما عامل OCR من بث مباشر لروكت ليغ. إنها تقرأ التغذية فقط، ولا تشاهد البث بنفسها."],
    "Local and private.": ["Local et privé.", "Local y privado.", "Local e privado.", "محلي وخاص."],
    "The page reads the feed in your browser and keeps the reading on this device. Nothing is uploaded, and no audio or video is captured. The default feed runs on your own computer.": ["La page lit le flux dans votre navigateur et garde la lecture sur cet appareil. Rien n'est envoyé, et aucun son ni aucune vidéo n'est capturé. Le flux par défaut tourne sur votre propre ordinateur.", "La página lee el feed en tu navegador y conserva la lectura en este dispositivo. No se sube nada y no se captura audio ni vídeo. El feed predeterminado se ejecuta en tu propio ordenador.", "A página lê o feed no seu navegador e mantém a leitura neste dispositivo. Nada é enviado, e nenhum áudio ou vídeo é capturado. O feed padrão roda no seu próprio computador.", "تقرأ الصفحة التغذية في متصفحك وتبقي القراءة على هذا الجهاز. لا يُرفع شيء ولا يُلتقط صوت أو فيديو. التغذية الافتراضية تعمل على حاسوبك."],
    "Start feed": ["Démarrer le flux", "Iniciar feed", "Iniciar feed", "ابدأ التغذية"],
    "Stop": ["Arrêter", "Detener", "Parar", "إيقاف"],
    "Local only: this page reads the feed in your browser from your own computer, or from a URL you enter. Nothing is uploaded. It only polls after you press Start feed. Default: http://localhost:8787/ocr-live.json": ["Local uniquement : cette page lit le flux dans votre navigateur depuis votre propre ordinateur, ou depuis une URL que vous saisissez. Rien n'est envoyé. Elle n'interroge le flux qu'après avoir appuyé sur Démarrer le flux. Par défaut : http://localhost:8787/ocr-live.json", "Solo local: esta página lee el feed en tu navegador desde tu propio ordenador, o desde una URL que introduzcas. No se sube nada. Solo consulta el feed después de pulsar Iniciar feed. Predeterminado: http://localhost:8787/ocr-live.json", "Somente local: esta página lê o feed no seu navegador a partir do seu próprio computador, ou de uma URL que você digitar. Nada é enviado. Ela só consulta o feed depois que você pressiona Iniciar feed. Padrão: http://localhost:8787/ocr-live.json", "محلي فقط: تقرأ هذه الصفحة التغذية في متصفحك من حاسوبك، أو من رابط تدخله. لا يُرفع شيء. لا تستعلم عن التغذية إلا بعد الضغط على «ابدأ التغذية». الافتراضي: http://localhost:8787/ocr-live.json"],
    "OCR sample": ["Exemple OCR", "Muestra OCR", "Amostra de OCR", "عينة OCR"],
    "No OCR text": ["Aucun texte OCR", "Sin texto OCR", "Sem texto de OCR", "لا يوجد نص OCR"],
    "No confidence data": ["Aucune donnée de confiance", "Sin datos de confianza", "Sem dados de confiança", "لا توجد بيانات ثقة"],
    "Beta — OCR can be wrong.": ["Bêta — l'OCR peut se tromper.", "Beta — el OCR puede equivocarse.", "Beta — o OCR pode errar.", "تجريبي — قد يخطئ OCR."],
    "Check the official score and clock on BLAST. A missed frame can show an old clock or a wrong digit.": ["Vérifiez le score et le chrono officiels sur BLAST. Une image manquée peut afficher un ancien chrono ou un mauvais chiffre.", "Comprueba el marcador y el reloj oficiales en BLAST. Un fotograma perdido puede mostrar un reloj antiguo o un dígito erróneo.", "Confira o placar e o relógio oficiais na BLAST. Um quadro perdido pode mostrar um relógio antigo ou um dígito errado.", "تحقق من النتيجة والمؤقت الرسميين على BLAST. قد يعرض الإطار الفائت مؤقتًا قديمًا أو رقمًا خاطئًا."],
    "Press Start feed to read the feed URL above. The page does not watch the stream itself; nothing is uploaded.": ["Appuyez sur Démarrer le flux pour lire l'URL du flux ci-dessus. La page ne regarde pas le stream elle-même ; rien n'est envoyé.", "Pulsa Iniciar feed para leer la URL del feed de arriba. La página no ve el stream por sí misma; no se sube nada.", "Pressione Iniciar feed para ler a URL do feed acima. A página não assiste à transmissão por conta própria; nada é enviado.", "اضغط «ابدأ التغذية» لقراءة رابط التغذية أعلاه. الصفحة لا تشاهد البث بنفسها؛ لا يُرفع شيء."],
    "The worker runs on a computer or server that stays on during the match. It opens the Twitch player, reads the scoreboard areas: the left score, clock, right score, and the team tags under the two badges, and writes the JSON feed about every second or two. The worker is separate from this page.": ["Le worker tourne sur un ordinateur ou un serveur allumé pendant le match. Il ouvre le lecteur Twitch, lit les zones du tableau d'affichage (score de gauche, chrono, score de droite et les tags d'équipe sous les deux badges) et écrit le flux JSON environ toutes les une à deux secondes. Le worker est séparé de cette page.", "El worker se ejecuta en un ordenador o servidor encendido durante el partido. Abre el reproductor de Twitch, lee las zonas del marcador (marcador izquierdo, reloj, marcador derecho y las etiquetas de equipo bajo las dos insignias) y escribe el feed JSON cada uno o dos segundos. El worker es independiente de esta página.", "O worker roda em um computador ou servidor ligado durante a partida. Ele abre o player da Twitch, lê as áreas do placar (placar esquerdo, relógio, placar direito e as tags de equipe sob os dois emblemas) e grava o feed JSON a cada um ou dois segundos. O worker é separado desta página.", "يعمل العامل على حاسوب أو خادم يبقى مشغّلًا أثناء المباراة. يفتح مشغّل Twitch، ويقرأ مناطق لوحة النتيجة: النتيجة اليسرى والمؤقت والنتيجة اليمنى ووسوم الفريقين تحت الشعارين، ويكتب تغذية JSON كل ثانية أو ثانيتين. العامل منفصل عن هذه الصفحة."],
    "The page turns a broadcast tag such as": ["La page transforme un tag de diffusion comme", "La página convierte una etiqueta de emisión como", "A página transforma uma tag de transmissão como", "تحوّل الصفحة وسم البث مثل"],
    "or": ["ou", "o", "ou", "أو"],
    "into the full team name, using the tournament team lists. The small word above the name shows the tag the worker read. If no team matches the tag, the page shows the tag alone.": ["en nom complet d'équipe, grâce aux listes d'équipes du tournoi. Le petit mot au-dessus du nom montre le tag lu par le worker. Si aucune équipe ne correspond au tag, la page affiche le tag seul.", "en el nombre completo del equipo, usando las listas de equipos del torneo. La palabra pequeña sobre el nombre muestra la etiqueta que leyó el worker. Si ningún equipo coincide, la página muestra la etiqueta sola.", "no nome completo da equipe, usando as listas de equipes do torneio. A palavra pequena acima do nome mostra a tag lida pelo worker. Se nenhuma equipe corresponder à tag, a página mostra só a tag.", "إلى اسم الفريق الكامل، باستخدام قوائم فرق البطولة. الكلمة الصغيرة فوق الاسم تعرض الوسم الذي قرأه العامل. إن لم يطابق أي فريق الوسم، تعرض الصفحة الوسم وحده."],
    "OCR is not perfect. Ads, replays, camera cuts, a changed overlay or a low stream quality can hide the scoreboard. The feed carries a time stamp; if it is older than 25 seconds the page marks it stale, and after 60 seconds it dims the values. The official score stays on": ["L'OCR n'est pas parfait. Les pubs, replays, changements de caméra, un habillage modifié ou une qualité de stream faible peuvent cacher le tableau d'affichage. Le flux porte un horodatage ; s'il date de plus de 25 secondes, la page le marque comme périmé, et après 60 secondes elle estompe les valeurs. Le score officiel reste sur", "El OCR no es perfecto. Los anuncios, repeticiones, cortes de cámara, una superposición cambiada o una baja calidad de stream pueden ocultar el marcador. El feed lleva una marca de tiempo; si tiene más de 25 segundos la página lo marca como obsoleto, y pasados 60 segundos atenúa los valores. El marcador oficial sigue en", "O OCR não é perfeito. Anúncios, replays, cortes de câmera, uma sobreposição alterada ou baixa qualidade de transmissão podem esconder o placar. O feed traz um carimbo de tempo; se for mais antigo que 25 segundos a página o marca como desatualizado, e após 60 segundos escurece os valores. O placar oficial fica em", "OCR ليس مثاليًا. قد تخفي الإعلانات أو الإعادات أو تغييرات الكاميرا أو واجهة متغيرة أو جودة بث منخفضة لوحة النتيجة. تحمل التغذية طابعًا زمنيًا؛ إذا تجاوز 25 ثانية تضع الصفحة علامة قديمة عليه، وبعد 60 ثانية تخفت القيم. تبقى النتيجة الرسمية على"],
    "the tournaments pages": ["les pages des tournois", "las páginas de torneos", "as páginas de torneios", "صفحات البطولات"],
    "Nothing is uploaded. The page only requests the feed address you enter, and the reading stays in this browser. It polls only after you press Start feed, pauses when the tab is hidden, and stops after a few failed attempts. Press Start feed again to retry.": ["Rien n'est envoyé. La page ne demande que l'adresse du flux que vous saisissez, et la lecture reste dans ce navigateur. Elle n'interroge le flux qu'après avoir appuyé sur Démarrer le flux, se met en pause quand l'onglet est masqué et s'arrête après quelques échecs. Appuyez de nouveau sur Démarrer le flux pour réessayer.", "No se sube nada. La página solo solicita la dirección del feed que introduzcas y la lectura se queda en este navegador. Solo consulta el feed tras pulsar Iniciar feed, se pausa cuando la pestaña está oculta y se detiene tras unos intentos fallidos. Vuelve a pulsar Iniciar feed para reintentar.", "Nada é enviado. A página só solicita o endereço do feed que você digitar, e a leitura fica neste navegador. Ela só consulta o feed depois que você pressiona Iniciar feed, pausa quando a aba está oculta e para após algumas tentativas com falha. Pressione Iniciar feed de novo para tentar outra vez.", "لا يُرفع شيء. تطلب الصفحة فقط عنوان التغذية الذي تدخله، وتبقى القراءة في هذا المتصفح. لا تستعلم إلا بعد الضغط على «ابدأ التغذية»، وتتوقف مؤقتًا عند إخفاء علامة التبويب، وتتوقف بعد بضع محاولات فاشلة. اضغط «ابدأ التغذية» مرة أخرى لإعادة المحاولة."],

    /* ---------- pick'ems ---------- */
    "Correct": ["Justes", "Aciertos", "Acertos", "الصحيحة"],
    "Picks": ["Pronostics", "Pronósticos", "Palpites", "التوقعات"],
    "RLCS · pick the winners": ["RLCS · choisissez les vainqueurs", "RLCS · elige los ganadores", "RLCS · escolha os vencedores", "RLCS · اختر الفائزين"],
    "Pick the champion of RLCS events and keep score. Picks stay on this device, and results stay hidden until you reveal them.": ["Choisissez le champion des événements RLCS et comptez vos points. Les choix restent sur cet appareil et les résultats restent masqués jusqu'à ce que vous les affichiez.", "Elige al campeón de los eventos de RLCS y suma puntos. Tus selecciones se quedan en este dispositivo y los resultados siguen ocultos hasta que los reveles.", "Escolha o campeão dos eventos da RLCS e marque pontos. Os palpites ficam neste dispositivo e os resultados ficam ocultos até você revelá-los.", "اختر بطل أحداث RLCS واجمع النقاط. تبقى اختياراتك على هذا الجهاز، وتبقى النتائج محجوبة حتى تُظهرها."],
    "Your Pick'ems card": ["Votre carte Pronostics", "Tu tarjeta de pronósticos", "Seu cartão de palpites", "بطاقة توقعاتك"],
    "Results are hidden by default. Champions and scores stay hidden until you reveal them.": ["Les résultats sont masqués par défaut. Les champions et les scores restent cachés jusqu'à ce que vous les affichiez.", "Los resultados están ocultos por defecto. Los campeones y marcadores siguen ocultos hasta que los reveles.", "Os resultados ficam ocultos por padrão. Campeões e placares ficam escondidos até você revelá-los.", "النتائج محجوبة افتراضيًا. يبقى الأبطال والنتائج مخفيين حتى تُظهرها."],
    "Reveal results": ["Afficher les résultats", "Revelar resultados", "Revelar resultados", "إظهار النتائج"],
    "Hide results": ["Masquer les résultats", "Ocultar resultados", "Ocultar resultados", "إخفاء النتائج"],
    "Copy picks": ["Copier les pronostics", "Copiar pronósticos", "Copiar palpites", "نسخ التوقعات"],
    "Clear picks": ["Effacer les pronostics", "Borrar pronósticos", "Limpar palpites", "مسح التوقعات"],
    "Type": ["Type", "Tipo", "Tipo", "النوع"],
    "All types": ["Tous les types", "Todos los tipos", "Todos os tipos", "كل الأنواع"],
    "Status": ["Statut", "Estado", "Status", "الحالة"],
    "All statuses": ["Tous les statuts", "Todos los estados", "Todos os status", "كل الحالات"],
    "The Pick'ems data did not load.": ["Les données de Pronostics ne se sont pas chargées.", "Los datos de pronósticos no se cargaron.", "Os dados dos palpites não carregaram.", "لم تُحمَّل بيانات التوقعات."],
    "No events match those filters.": ["Aucun événement ne correspond à ces filtres.", "Ningún evento coincide con esos filtros.", "Nenhum evento corresponde a esses filtros.", "لا توجد أحداث تطابق هذه المرشحات."],
    "No events match those filters": ["Aucun événement ne correspond à ces filtres.", "Ningún evento coincide con esos filtros.", "Nenhum evento corresponde a esses filtros.", "لا توجد أحداث تطابق هذه المرشحات"],
    "Show more events": ["Afficher plus d'événements", "Mostrar más eventos", "Mostrar mais eventos", "عرض المزيد من الأحداث"],
    "How Pick'ems work": ["Comment marchent les pronostics", "Cómo funcionan los pronósticos", "Como funcionam os palpites", "كيف تعمل التوقعات"],
    "3 points per correct pick": ["3 points par bon pronostic", "3 puntos por acierto", "3 pontos por acerto", "3 نقاط لكل توقع صحيح"],
    "Pick the champion of any event with a published team list. Each correct pick earns 3 points.": ["Choisissez le champion de tout événement dont la liste d'équipes est publiée. Chaque bon choix rapporte 3 points.", "Elige al campeón de cualquier evento con lista de equipos publicada. Cada acierto gana 3 puntos.", "Escolha o campeão de qualquer evento com lista de equipes publicada. Cada acerto vale 3 pontos.", "اختر بطل أي حدث نُشرت قائمة فرقه. كل توقع صحيح يمنح 3 نقاط."],
    "Private on this device": ["Privé sur cet appareil", "Privado en este dispositivo", "Privado neste dispositivo", "خاص على هذا الجهاز"],
    "Picks and the results switch live in this browser only. No account, no server and no tracking.": ["Les pronostics et l'affichage des résultats vivent uniquement dans ce navigateur. Pas de compte, pas de serveur, pas de pistage.", "Las selecciones y el interruptor de resultados viven solo en este navegador. Sin cuenta, sin servidor y sin rastreo.", "Os palpites e a opção de resultados vivem só neste navegador. Sem conta, sem servidor e sem rastreamento.", "التوقعات ومفتاح النتائج يعملان في هذا المتصفح فقط. بلا حساب ولا خادم ولا تتبع."],
    "Results hidden by default": ["Résultats masqués par défaut", "Resultados ocultos por defecto", "Resultados ocultos por padrão", "النتائج محجوبة افتراضيًا"],
    "Completed events show no champion and no score until you click Reveal results. Completed events lock while results are visible.": ["Les événements terminés n'affichent ni champion ni score avant que vous cliquiez sur Afficher les résultats. Les événements terminés se verrouillent tant que les résultats sont visibles.", "Los eventos completados no muestran campeón ni marcador hasta que hagas clic en Revelar resultados. Los eventos completados se bloquean mientras los resultados están visibles.", "Eventos concluídos não mostram campeão nem placar até você clicar em Revelar resultados. Eventos concluídos ficam travados enquanto os resultados estão visíveis.", "الأحداث المكتملة لا تعرض بطلًا ولا نتيجة حتى تضغط «إظهار النتائج». تُقفل الأحداث المكتملة ما دامت النتائج ظاهرة."],
    "Upcoming events": ["Événements à venir", "Próximos eventos", "Próximos eventos", "الأحداث القادمة"],
    "Events without a published team list cannot be picked yet. They open for picks when the team list arrives.": ["Les événements sans liste d'équipes publiée ne peuvent pas encore être pronostiqués. Ils s'ouvrent aux pronostics quand la liste arrive.", "Los eventos sin lista de equipos publicada aún no se pueden pronosticar. Se abren a pronósticos cuando llega la lista.", "Eventos sem lista de equipes publicada ainda não podem receber palpites. Eles abrem para palpites quando a lista chega.", "الأحداث التي لم تُنشر قائمة فرقها لا يمكن التوقع بها بعد. تُفتح للتوقعات عند وصول قائمة الفرق."],
    "Event data comes from BLAST.tv and Wikipedia through Road To Pro's tournament database.": ["Les données des événements viennent de BLAST.tv et Wikipédia via la base de tournois de Road To Pro.", "Los datos de eventos vienen de BLAST.tv y Wikipedia a través de la base de torneos de Road To Pro.", "Os dados dos eventos vêm da BLAST.tv e da Wikipédia pelo banco de torneios do Road To Pro.", "تأتي بيانات الأحداث من BLAST.tv وويكيبيديا عبر قاعدة بطولات Road To Pro."],
    "Filter events": ["Filtrer les événements", "Filtrar eventos", "Filtrar eventos", "تصفية الأحداث"],
    "Search event, team or region": ["Rechercher un événement, une équipe ou une région", "Buscar evento, equipo o región", "Pesquisar evento, equipe ou região", "ابحث عن حدث أو فريق أو منطقة"],
    "Search events": ["Rechercher des événements", "Buscar eventos", "Pesquisar eventos", "بحث في الأحداث"],
    "Filter by season": ["Filtrer par saison", "Filtrar por temporada", "Filtrar por temporada", "تصفية حسب الموسم"],
    "Filter by status": ["Filtrer par statut", "Filtrar por estado", "Filtrar por status", "تصفية حسب الحالة"],
    "No pick yet.": ["Pas encore de choix.", "Aún sin elección.", "Ainda sem palpite.", "لا اختيار بعد."],
    "Untitled event": ["Événement sans titre", "Evento sin título", "Evento sem título", "حدث بلا عنوان"],
    "Your champion pick": ["Votre choix de champion", "Tu campeón elegido", "Seu campeão escolhido", "اختيارك للبطل"],
    "No champion recorded in the source.": ["Aucun champion enregistré dans la source.", "No hay campeón registrado en la fuente.", "Nenhum campeão registrado na fonte.", "لم يُسجَّل بطل في المصدر."],
    "No picks to copy yet. Choose a champion first.": ["Aucun pronostic à copier. Choisissez d'abord un champion.", "Aún no hay pronósticos que copiar. Elige primero un campeón.", "Ainda não há palpites para copiar. Escolha um campeão primeiro.", "لا توجد توقعات لنسخها بعد. اختر بطلًا أولًا."],
    "No picks yet. Pick the champion of any event below, then reveal results to score your picks.": ["Aucun pronostic pour le moment. Choisissez le champion d'un événement ci-dessous, puis affichez les résultats pour marquer vos points.", "Aún no hay pronósticos. Elige al campeón de cualquier evento de abajo y luego revela los resultados para sumar tus puntos.", "Ainda sem palpites. Escolha o campeão de qualquer evento abaixo e depois revele os resultados para pontuar.", "لا توقعات بعد. اختر بطل أي حدث أدناه، ثم أظهر النتائج لاحتساب نقاطك."],
    "All picks cleared on this device.": ["Tous les pronostics ont été effacés sur cet appareil.", "Todos los pronósticos se borraron en este dispositivo.", "Todos os palpites foram apagados neste dispositivo.", "مُسحت كل التوقعات على هذا الجهاز."],
    "Press the button again to remove every pick on this device.": ["Appuyez à nouveau sur le bouton pour supprimer tous les pronostics de cet appareil.", "Pulsa el botón otra vez para borrar todos los pronósticos de este dispositivo.", "Pressione o botão de novo para remover todos os palpites deste dispositivo.", "اضغط الزر مرة أخرى لإزالة كل التوقعات على هذا الجهاز."],
    "Could not copy automatically. Your picks stay saved on this device.": ["Impossible de copier automatiquement. Vos pronostics restent enregistrés sur cet appareil.", "No se pudo copiar automáticamente. Tus pronósticos siguen guardados en este dispositivo.", "Não foi possível copiar automaticamente. Seus palpites continuam salvos neste dispositivo.", "تعذّر النسخ تلقائيًا. تبقى توقعاتك محفوظة على هذا الجهاز."],
    "Events did not load.": ["Les événements ne se sont pas chargés.", "Los eventos no se cargaron.", "Os eventos não carregaram.", "لم تُحمَّل الأحداث."],
    "The request failed. Check your connection and try again.": ["La requête a échoué. Vérifiez votre connexion et réessayez.", "La solicitud falló. Comprueba tu conexión e inténtalo de nuevo.", "A solicitação falhou. Verifique sua conexão e tente novamente.", "فشل الطلب. تحقق من اتصالك وحاول مرة أخرى."],
    "The request timed out. Check your connection and try again.": ["La requête a expiré. Vérifiez votre connexion et réessayez.", "La solicitud agotó el tiempo. Comprueba tu conexión e inténtalo de nuevo.", "A solicitação expirou. Verifique sua conexão e tente novamente.", "انتهت مهلة الطلب. تحقق من اتصالك وحاول مرة أخرى."],
    "No team list in the source for this event, so there is nothing to pick.": ["Aucune liste d'équipes dans la source pour cet événement, il n'y a donc rien à pronostiquer.", "No hay lista de equipos en la fuente para este evento, así que no hay nada que elegir.", "Não há lista de equipes na fonte para este evento, então não há o que escolher.", "لا قائمة فرق في المصدر لهذا الحدث، لذا لا يوجد ما يُختار."],
    "No result recorded, so this event is not scored.": ["Aucun résultat enregistré, cet événement n'est donc pas marqué.", "No hay resultado registrado, así que este evento no puntúa.", "Nenhum resultado registrado, então este evento não pontua.", "لا نتيجة مسجلة، لذا لا يُحتسب هذا الحدث."],
    "Teams not published yet. Check back when the bracket is out.": ["Équipes pas encore publiées. Revenez quand le tableau sortira.", "Equipos aún no publicados. Vuelve cuando salga el cuadro.", "Equipes ainda não publicadas. Volte quando a chave sair.", "لم تُنشر الفرق بعد. عُد عندما يصدر الجدول."],
    "Results are hidden again. Completed events can be picked while results are hidden.": ["Les résultats sont de nouveau masqués. Les événements terminés peuvent être pronostiqués tant que les résultats sont cachés.", "Los resultados están ocultos otra vez. Los eventos completados se pueden pronosticar mientras los resultados están ocultos.", "Os resultados estão ocultos de novo. Eventos concluídos podem receber palpites enquanto os resultados estão ocultos.", "النتائج محجوبة مرة أخرى. يمكن التوقع بالأحداث المكتملة ما دامت النتائج محجوبة."],
    "Results are shown. Completed events are locked while results are visible. Hide results to change a past pick.": ["Les résultats sont affichés. Les événements terminés sont verrouillés tant que les résultats sont visibles. Masquez les résultats pour modifier un pronostic passé.", "Los resultados están visibles. Los eventos completados se bloquean mientras los resultados están visibles. Oculta los resultados para cambiar un pronóstico pasado.", "Os resultados estão visíveis. Eventos concluídos ficam travados enquanto os resultados estão visíveis. Oculte os resultados para mudar um palpite passado.", "النتائج ظاهرة. تُقفل الأحداث المكتملة ما دامت النتائج ظاهرة. أخفِ النتائج لتغيير توقع سابق."],
    "Results are shown. Completed events are locked while results are visible.": ["Les résultats sont affichés. Les événements terminés sont verrouillés tant que les résultats sont visibles.", "Los resultados están visibles. Los eventos completados se bloquean mientras los resultados están visibles.", "Os resultados estão visíveis. Eventos concluídos ficam travados enquanto os resultados estão visíveis.", "النتائج ظاهرة. تُقفل الأحداث المكتملة ما دامت النتائج ظاهرة."],
    "Pick'ems could not load the tournament data.": ["Pronostics n'a pas pu charger les données des tournois.", "Los pronósticos no pudieron cargar los datos de los torneos.", "Os palpites não conseguiram carregar os dados dos torneios.", "تعذّر على التوقعات تحميل بيانات البطولات."],
    "No pick yet · result hidden": ["Pas encore de choix · résultat masqué", "Aún sin elección · resultado oculto", "Ainda sem palpite · resultado oculto", "لا اختيار بعد · النتيجة محجوبة"],
    "Missed · 0 points": ["Raté · 0 point", "Fallado · 0 puntos", "Errado · 0 ponto", "خطأ · 0 نقاط"],
    "No pick made · 0 points": ["Aucun choix · 0 point", "Sin elección · 0 puntos", "Sem palpite · 0 ponto", "لا اختيار · 0 نقاط"],
    /* ---------- 3D match viewer ---------- */
    "Main content": ["Contenu principal", "Contenido principal", "Conteúdo principal", "المحتوى الرئيسي"],
    "Match centre · 3D": ["Centre de match · 3D", "Centro de partidos · 3D", "Central de partidas · 3D", "مركز المباريات · ثلاثي الأبعاد"],
    "Watch the bots play": ["Regarder les bots jouer", "Mira jugar a los bots", "Veja os bots jogarem", "شاهد الروبوتات تلعب"],
    "Watch Whiskers, Nexto or your own self-trained bot play a Rocket League-style match in 3D. The bot files download only when you press Watch.": ["Regardez Whiskers, Nexto ou votre propre bot entraîné jouer un match de style Rocket League en 3D. Les fichiers des bots ne se téléchargent que quand vous appuyez sur Regarder.", "Mira a Whiskers, Nexto o tu propio bot entrenado jugar un partido al estilo Rocket League en 3D. Los archivos de los bots solo se descargan al pulsar Ver.", "Assista ao Whiskers, Nexto ou ao seu próprio bot treinado jogar uma partida no estilo Rocket League em 3D. Os arquivos dos bots só são baixados quando você pressiona Assistir.", "شاهد Whiskers أو Nexto أو روبوتك المدرّب يلعب مباراة بأسلوب Rocket League بتقنية ثلاثية الأبعاد. تُنزَّل ملفات الروبوتات فقط عند الضغط على مشاهدة."],
    "Starting download…": ["Démarrage du téléchargement…", "Iniciando descarga…", "Iniciando download…", "جارٍ بدء التنزيل…"],
    "Watch 3D match": ["Regarder le match 3D", "Ver partido 3D", "Assistir partida 3D", "شاهد مباراة ثلاثية الأبعاد"],
    "The bot files load after you press Watch.": ["Les fichiers des bots se chargent après avoir appuyé sur Regarder.", "Los archivos de los bots se cargan después de pulsar Ver.", "Os arquivos dos bots carregam depois que você pressiona Assistir.", "تُحمَّل ملفات الروبوتات بعد الضغط على مشاهدة."],
    "Fan-made site. Not affiliated with Psyonix or Epic Games.": ["Site de fan. Sans affiliation avec Psyonix ou Epic Games.", "Sitio de fans. Sin afiliación con Psyonix ni Epic Games.", "Site de fãs. Sem afiliação com a Psyonix ou a Epic Games.", "موقع من صنع المعجبين. غير تابع لـ Psyonix أو Epic Games."],
    "Match centre": ["Centre de match", "Centro de partidos", "Central de partidas", "مركز المباريات"],
    "Blue": ["Bleu", "Azul", "Azul", "الأزرق"],
    "Kickoff": ["Engagement", "Saque inicial", "Pontapé inicial", "انطلاق المباراة"],
    "Orange": ["Orange", "Naranja", "Laranja", "البرتقالي"],
    "Bronze": ["Bronze", "Bronce", "Bronze", "برونزي"],
    "Camera": ["Caméra", "Cámara", "Câmera", "الكاميرا"],
    "keys 1–6, D": ["touches 1–6, D", "teclas 1–6, D", "teclas 1–6, D", "المفاتيح 1–6، D"],
    "Blue 1": ["Bleu 1", "Azul 1", "Azul 1", "الأزرق 1"],
    "Blue 2": ["Bleu 2", "Azul 2", "Azul 2", "الأزرق 2"],
    "Orange 1": ["Orange 1", "Naranja 1", "Laranja 1", "البرتقالي 1"],
    "Orange 2": ["Orange 2", "Naranja 2", "Laranja 2", "البرتقالي 2"],
    "Orange 3": ["Orange 3", "Naranja 3", "Laranja 3", "البرتقالي 3"],
    "Director": ["Réalisateur", "Director", "Diretor", "المخرج"],
    "Mode": ["Mode", "Modo", "Modo", "الوضع"],
    "Difficulty": ["Difficulté", "Dificultad", "Dificuldade", "الصعوبة"],
    "Silver": ["Argent", "Plata", "Prata", "فضي"],
    "Gold": ["Or", "Oro", "Ouro", "ذهبي"],
    "Platinum": ["Platine", "Platino", "Platina", "بلاتيني"],
    "Diamond": ["Diamant", "Diamante", "Diamante", "ماسي"],
    "Grand Champion": ["Grand Champion", "Gran Campeón", "Grande Campeão", "البطل الأعلى"],
    "Supersonic Legend": ["Légende supersonique", "Leyenda supersónica", "Lenda supersônica", "الأسطورة الأسرع من الصوت"],
    "Pro League": ["Pro League", "Liga Pro", "Liga Pro", "الدوري الاحترافي"],
    "Own Bot (self-trained)": ["Bot perso (auto-entraîné)", "Bot propio (autoentrenado)", "Bot próprio (autotreinado)", "روبوتك الخاص (مدرّب ذاتيًا)"],
    "Low speed, poor accuracy, frequent whiffs.": ["Vitesse faible, précision médiocre, ratés fréquents.", "Poca velocidad, mala precisión, fallos frecuentes.", "Velocidade baixa, precisão ruim, erros frequentes.", "سرعة منخفضة ودقة ضعيفة وإخفاقات متكررة."],
    "Speed": ["Vitesse", "Velocidad", "Velocidade", "السرعة"],
    "Accuracy": ["Précision", "Precisión", "Precisão", "الدقة"],
    "Whiff chance": ["Chance de rater", "Probabilidad de fallo", "Chance de errar", "احتمال الخطأ"],
    "Boost": ["Boost", "Boost", "Boost", "الدفع المعزّز"],
    "Use the buttons or these keys: Space pauses or resumes, C changes the camera, R restarts the match, M mutes sound, plus and minus change speed, 1 to 6 pick a car camera and D picks the director camera.": ["Utilisez les boutons ou ces touches : Espace met en pause ou reprend, C change la caméra, R relance le match, M coupe le son, plus et moins changent la vitesse, 1 à 6 choisissent une caméra de voiture et D choisit la caméra réalisateur.", "Usa los botones o estas teclas: Espacio pausa o reanuda, C cambia la cámara, R reinicia el partido, M silencia el sonido, más y menos cambian la velocidad, 1 a 6 eligen una cámara de coche y D elige la cámara de director.", "Use os botões ou estas teclas: Espaço pausa ou retoma, C troca a câmera, R reinicia a partida, M silencia o som, mais e menos mudam a velocidade, 1 a 6 escolhem uma câmera de carro e D escolhe a câmera do diretor.", "استخدم الأزرار أو هذه المفاتيح: مسافة للإيقاف المؤقت أو الاستئناف، وC لتغيير الكاميرا، وR لإعادة المباراة، وM لكتم الصوت، وزائد وناقص لتغيير السرعة، والأرقام 1 إلى 6 لاختيار كاميرا سيارة، وD لكاميرا المخرج."],
    "Pause": ["Pause", "Pausa", "Pausar", "إيقاف مؤقت"],
    "Restart": ["Recommencer", "Reiniciar", "Reiniciar", "إعادة"],
    "Camera · Blue 1": ["Caméra · Bleu 1", "Cámara · Azul 1", "Câmera · Azul 1", "الكاميرا · الأزرق 1"],
    "Camera · Blue 2": ["Caméra · Bleu 2", "Cámara · Azul 2", "Câmera · Azul 2", "الكاميرا · الأزرق 2"],
    "Camera · Orange 1": ["Caméra · Orange 1", "Cámara · Naranja 1", "Câmera · Laranja 1", "الكاميرا · البرتقالي 1"],
    "Camera · Orange 2": ["Caméra · Orange 2", "Cámara · Naranja 2", "Câmera · Laranja 2", "الكاميرا · البرتقالي 2"],
    "Camera · Orange 3": ["Caméra · Orange 3", "Cámara · Naranja 3", "Câmera · Laranja 3", "الكاميرا · البرتقالي 3"],
    "Camera · Director": ["Caméra · Réalisateur", "Cámara · Director", "Câmera · Diretor", "الكاميرا · المخرج"],
    "Speed 1×": ["Vitesse 1×", "Velocidad 1×", "Velocidade 1×", "السرعة 1×"],
    "Space": ["Espace", "Espacio", "Espaço", "مسافة"],
    "pause": ["pause", "pausa", "pausa", "إيقاف مؤقت"],
    "camera": ["caméra", "cámara", "câmera", "الكاميرا"],
    "restart": ["recommencer", "reiniciar", "reiniciar", "إعادة"],
    "mute": ["couper le son", "silenciar", "silenciar", "كتم الصوت"],
    "Replay": ["Replay", "Repetición", "Replay", "الإعادة"],
    "Skip": ["Passer", "Saltar", "Pular", "تخطَّ"],
    "Paused": ["En pause", "En pausa", "Pausado", "متوقف مؤقتًا"],
    "Playback speed": ["Vitesse de lecture", "Velocidad de reproducción", "Velocidade de reprodução", "سرعة التشغيل"],
    "Resume": ["Reprendre", "Reanudar", "Retomar", "استئناف"],
    "Restart match": ["Recommencer le match", "Reiniciar partido", "Reiniciar partida", "إعادة المباراة"],
    "Skip to full time": ["Passer au coup de sifflet final", "Saltar al final", "Pular para o fim", "تخطَّ إلى نهاية المباراة"],
    "Sound on": ["Son activé", "Sonido activado", "Som ligado", "الصوت مفعّل"],
    "Mute sound": ["Couper le son", "Silenciar sonido", "Silenciar som", "كتم الصوت"],
    "Skipping the match. This can take a moment.": ["Le match est passé. Cela peut prendre un instant.", "Saltando el partido. Esto puede tardar un momento.", "Pulando a partida. Isso pode levar um instante.", "جارٍ تخطي المباراة. قد يستغرق هذا لحظة."],
    "speed": ["vitesse", "velocidad", "velocidade", "السرعة"],
    "close": ["fermer", "cerrar", "fechar", "إغلاق"],
    "Full time": ["Fin du match", "Final del partido", "Fim da partida", "نهاية المباراة"],
    "Match over": ["Match terminé", "Partido terminado", "Partida encerrada", "انتهت المباراة"],
    "Stats are counted from this match only.": ["Les stats ne comptent que ce match.", "Las estadísticas solo cuentan este partido.", "As estatísticas contam apenas esta partida.", "الإحصائيات محسوبة من هذه المباراة فقط."],
    "Rematch": ["Rejouer", "Revancha", "Revanche", "إعادة المباراة"],
    "Change rank": ["Changer de rang", "Cambiar de rango", "Mudar de rank", "تغيير الرتبة"],
    "Back to site": ["Retour au site", "Volver al sitio", "Voltar ao site", "العودة إلى الموقع"],
    "Skipping to full time…": ["Passage à la fin du match…", "Saltando al final…", "Pulando para o fim…", "جارٍ التخطي إلى نهاية المباراة…"],
    "GOAL!": ["BUT !", "¡GOL!", "GOL!", "هدف!"],
    "Blue win": ["Victoire bleue", "Gana el azul", "Vitória azul", "فوز الأزرق"],
    "Orange win": ["Victoire orange", "Gana el naranja", "Vitória laranja", "فوز البرتقالي"],
    "Draw": ["Match nul", "Empate", "Empate", "تعادل"],
    "Overtime": ["Prolongation", "Prórroga", "Prorrogação", "وقت إضافي"],
    "Loading the bots": ["Chargement des bots", "Cargando los bots", "Carregando os bots", "جارٍ تحميل الروبوتات"],
    "The match could not start": ["Le match n'a pas pu démarrer", "El partido no pudo empezar", "A partida não pôde começar", "تعذّر بدء المباراة"],
    "The 3D viewer needs its bot files before kick-off. Nothing else on the site is affected.": ["La visionneuse 3D a besoin des fichiers de bots avant le coup d'envoi. Rien d'autre sur le site n'est touché.", "El visor 3D necesita los archivos de los bots antes del inicio. Nada más en el sitio se ve afectado.", "O visualizador 3D precisa dos arquivos dos bots antes do início. Nada mais no site é afetado.", "يحتاج العارض ثلاثي الأبعاد إلى ملفات الروبوتات قبل انطلاق المباراة. لا يتأثر أي شيء آخر في الموقع."],
    "The files download once; later visits can reuse your browser cache. Kick-off starts when they are ready.": ["Les fichiers se téléchargent une fois ; les visites suivantes peuvent réutiliser le cache du navigateur. Le coup d'envoi commence quand ils sont prêts.", "Los archivos se descargan una vez; las visitas posteriores pueden reutilizar la caché del navegador. El inicio empieza cuando están listos.", "Os arquivos são baixados uma vez; visitas posteriores podem reutilizar o cache do navegador. O início começa quando eles estiverem prontos.", "تُنزَّل الملفات مرة واحدة، ويمكن للزيارات اللاحقة إعادة استخدام ذاكرة المتصفح. تنطلق المباراة عند جاهزيتها."],
    "3D match view: a Rocket League-style pitch with Blue and Orange cars and a ball": ["Vue 3D du match : un terrain de style Rocket League avec des voitures bleues et orange et un ballon", "Vista 3D del partido: una cancha al estilo Rocket League con coches azules y naranjas y un balón", "Vista 3D da partida: um campo no estilo Rocket League com carros azuis e laranjas e uma bola", "عرض ثلاثي الأبعاد للمباراة: ملعب بأسلوب Rocket League مع سيارتين زرقاء وبرتقالية وكرة"],
    "Download progress": ["Progression du téléchargement", "Progreso de la descarga", "Progresso do download", "تقدم التنزيل"],
    "Sound on/off (M)": ["Son activé/désactivé (M)", "Sonido on/off (M)", "Som ligado/desligado (M)", "الصوت تشغيل/إيقاف (M)"],
    "Sound on or off": ["Activer ou couper le son", "Activar o silenciar el sonido", "Ligar ou desligar o som", "تشغيل الصوت أو إيقافه"],
    "Back to previous page": ["Retour à la page précédente", "Volver a la página anterior", "Voltar à página anterior", "العودة إلى الصفحة السابقة"],
    "Match mode": ["Mode de match", "Modo de partido", "Modo de partida", "وضع المباراة"],
    "Match controls": ["Contrôles du match", "Controles del partido", "Controles da partida", "أدوات التحكم بالمباراة"],
    "Close pause menu": ["Fermer le menu pause", "Cerrar el menú de pausa", "Fechar o menu de pausa", "إغلاق قائمة الإيقاف المؤقت"],

    /* ---------- strings built by page scripts ---------- */
    "Results are hidden": ["Résultats masqués", "Resultados ocultos", "Resultados ocultos", "النتائج محجوبة"],
    "Event FAQ": ["FAQ de l'événement", "Preguntas frecuentes del evento", "Perguntas frequentes do evento", "الأسئلة الشائعة للحدث"],
    "Match preview": ["Aperçu du match", "Vista previa del partido", "Prévia da partida", "معاينة المباراة"],
    "Match preview is unavailable right now. The event data on this page still works.": ["L'aperçu du match est indisponible pour le moment. Les données de l'événement sur cette page fonctionnent toujours.", "La vista previa del partido no está disponible ahora. Los datos del evento en esta página siguen funcionando.", "A prévia da partida está indisponível agora. Os dados do evento nesta página continuam funcionando.", "معاينة المباراة غير متاحة الآن. بيانات الحدث في هذه الصفحة ما زالت تعمل."],
    "Loading match stats…": ["Chargement des stats du match…", "Cargando estadísticas del partido…", "Carregando estatísticas da partida…", "جارٍ تحميل إحصائيات المباراة…"],
    "Loading preview…": ["Chargement de l'aperçu…", "Cargando vista previa…", "Carregando prévia…", "جارٍ تحميل المعاينة…"],
    "No match data published for this event.": ["Aucune donnée de match publiée pour cet événement.", "No se publicaron datos de partido para este evento.", "Nenhum dado de partida publicado para este evento.", "لم تُنشر بيانات مباريات لهذا الحدث."],
    "No bracket data published for this event.": ["Aucune donnée de tableau publiée pour cet événement.", "No se publicaron datos de cuadro para este evento.", "Nenhum dado de chave publicado para este evento.", "لم تُنشر بيانات جدول لهذا الحدث."],
    "No group standings published for this event. Open the Bracket or Matches tab for its results.": ["Aucun classement de groupe publié pour cet événement. Ouvrez l'onglet Tableau ou Matchs pour ses résultats.", "No se publicó clasificación de grupos para este evento. Abre la pestaña Cuadro o Partidos para ver sus resultados.", "Nenhuma classificação de grupos publicada para este evento. Abra a aba Chave ou Partidas para ver os resultados.", "لم يُنشر ترتيب المجموعات لهذا الحدث. افتح علامة الجدول أو المباريات لرؤية نتائجه."],
    "No team list published for this event.": ["Aucune liste d'équipes publiée pour cet événement.", "No se publicó lista de equipos para este evento.", "Nenhuma lista de equipes publicada para este evento.", "لم تُنشر قائمة فرق لهذا الحدث."],
    "This event uses group tables, not a knockout bracket. Open the Standings tab.": ["Cet événement utilise des tableaux de groupe, pas un tableau à élimination. Ouvrez l'onglet Classement.", "Este evento usa tablas de grupos, no un cuadro eliminatorio. Abre la pestaña Clasificación.", "Este evento usa tabelas de grupos, não uma chave eliminatória. Abra a aba Classificação.", "يستخدم هذا الحدث جداول مجموعات لا جدول إقصاء. افتح علامة الترتيب."],
    "BLAST has no game stats until the match starts.": ["BLAST n'a pas de stats de match avant le début du match.", "BLAST no tiene estadísticas del partido hasta que empieza.", "A BLAST não tem estatísticas da partida até ela começar.", "لا تتوفر إحصائيات المباراة على BLAST قبل بدئها."],
    "BLAST hosts the event page. Check it for tickets and venue details.": ["BLAST héberge la page de l'événement. Consultez-la pour les billets et le lieu.", "BLAST aloja la página del evento. Consúltala para entradas y sede.", "A BLAST hospeda a página do evento. Confira lá ingressos e local.", "تستضيف BLAST صفحة الحدث. راجعها لتفاصيل التذاكر والمكان."],
    "Crossed-out teams are knocked out of this event.": ["Les équipes barrées sont éliminées de cet événement.", "Los equipos tachados están eliminados de este evento.", "As equipes riscadas estão eliminadas deste evento.", "الفرق المشطوبة خرجت من هذا الحدث."],
    "Each band comes from the round a team went out in. A team that is still in the bracket has no band.": ["Chaque bande vient du tour où l'équipe est sortie. Une équipe encore dans le tableau n'a pas de bande.", "Cada banda sale de la ronda en la que cayó el equipo. Un equipo que sigue en el cuadro no tiene banda.", "Cada faixa vem da rodada em que a equipe saiu. Uma equipe ainda na chave não tem faixa.", "كل شريط يأتي من الجولة التي خرج منها الفريق. الفريق الذي ما زال في الجدول ليس له شريط."],
    "Head to head at this event": ["Face-à-face dans cet événement", "Cara a cara en este evento", "Confronto direto neste evento", "المواجهة المباشرة في هذا الحدث"],
    "Only the published placements are known for this event.": ["Seules les places publiées sont connues pour cet événement.", "Solo se conocen las posiciones publicadas para este evento.", "Só se conhecem as colocações publicadas para este evento.", "المعروف لهذا الحدث هو المراكز المنشورة فقط."],
    "The source lists placements, not the full team field.": ["La source liste les places, pas tout le plateau d'équipes.", "La fuente lista posiciones, no el cuadro completo de equipos.", "A fonte lista colocações, não o campo completo de equipes.", "يذكر المصدر المراكز لا قائمة الفرق الكاملة."],
    "The source does not publish round names for this stage, so the matches are shown in order.": ["La source ne publie pas le nom des tours pour cette phase, les matchs sont donc affichés dans l'ordre.", "La fuente no publica nombres de ronda para esta fase, así que los partidos se muestran en orden.", "A fonte não publica nomes de rodada para esta fase, então as partidas aparecem em ordem.", "لا ينشر المصدر أسماء الجولات لهذه المرحلة، لذا تُعرض المباريات بالترتيب."],
    "The later rounds are projected from the published results. The source has not scheduled them yet, so they show where each team will come from.": ["Les tours suivants sont projetés à partir des résultats publiés. La source ne les a pas encore programmés ; ils indiquent donc d'où viendra chaque équipe.", "Las rondas posteriores se proyectan con los resultados publicados. La fuente aún no las ha programado, así que muestran de dónde vendrá cada equipo.", "As rodadas seguintes são projetadas a partir dos resultados publicados. A fonte ainda não as agendou, então mostram de onde cada equipe virá.", "الجولات اللاحقة متوقعة من النتائج المنشورة. لم يجدولها المصدر بعد، لذا تعرض من أين سيأتي كل فريق."],
    "No player stats for this game.": ["Aucune stat de joueur pour ce match.", "Sin estadísticas de jugadores para este juego.", "Sem estatísticas de jogadores para este jogo.", "لا توجد إحصائيات لاعبين لهذه المباراة."],
    "No public market price and no public player ratings for these teams, so the page does not guess a win chance.": ["Aucune cote publique et aucune note publique de joueurs pour ces équipes, la page n'invente donc pas de chance de victoire.", "No hay cuota pública ni valoraciones públicas de jugadores para estos equipos, así que la página no adivina una probabilidad de victoria.", "Não há cotação pública nem notas públicas de jogadores para essas equipes, então a página não chuta uma chance de vitória.", "لا سعر سوق عام ولا تقييمات لاعبين منشورة لهذين الفريقين، لذا لا تخمّن الصفحة فرصة الفوز."],
    "Prize split": ["Répartition de la dotation", "Reparto del premio", "Divisão da premiação", "توزيع الجوائز"],
    "Prize unknown": ["Dotation inconnue", "Premio desconocido", "Premiação desconhecida", "الجائزة غير معروفة"],
    "The prize split is not in our data for this event.": ["La répartition de la dotation n'est pas dans nos données pour cet événement.", "El reparto del premio no está en nuestros datos para este evento.", "A divisão da premiação não está nos nossos dados para este evento.", "توزيع الجوائز غير موجود في بياناتنا لهذا الحدث."],
    "Stages": ["Phases", "Fases", "Fases", "المراحل"],
    "Most titles": ["Plus de titres", "Más títulos", "Mais títulos", "الأكثر ألقابًا"],
    "Upper bracket": ["Tableau supérieur", "Cuadro superior", "Chave superior", "الجدول الأعلى"],
    "Lower bracket": ["Tableau inférieur", "Cuadro inferior", "Chave inferior", "الجدول الأدنى"],
    "Grand Final": ["Grande finale", "Gran final", "Grande final", "النهائي الكبير"],
    "Round": ["Tour", "Ronda", "Rodada", "الدور"],
    "Place": ["Place", "Puesto", "Posição", "المركز"],
    "Prize": ["Dotation", "Premio", "Premiação", "الجائزة"],
    "Total": ["Total", "Total", "Total", "المجموع"],
    "Rating": ["Note", "Valoración", "Nota", "التقييم"],
    "Diff": ["Diff.", "Dif.", "Dif.", "الفارق"],
    "Dem": ["Démol.", "Demo", "Demo", "تدمير"],
    "Taken": ["Subis", "Recibidos", "Sofridas", "متلقّاة"],
    "Projected": ["Projeté", "Proyectado", "Projetado", "متوقع"],
    "Hidden": ["Masqué", "Oculto", "Oculto", "محجوب"],
    "Finish": ["Place", "Puesto", "Posição", "المركز"],
    "Series totals": ["Totaux de la série", "Totales de la serie", "Totais da série", "إجماليات السلسلة"],
    "Simulate": ["Simuler", "Simular", "Simular", "محاكاة"],
    "Simulate this event ↗": ["Simuler cet événement ↗", "Simular este evento ↗", "Simular este evento ↗", "حاكِ هذا الحدث ↗"],
    "Event page ↗": ["Page de l'événement ↗", "Página del evento ↗", "Página do evento ↗", "صفحة الحدث ↗"],
    "Replay ↗": ["Replay ↗", "Repetición ↗", "Replay ↗", "الإعادة ↗"],
    "Watch on BLAST.tv ↗": ["Regarder sur BLAST.tv ↗", "Ver en BLAST.tv ↗", "Assistir na BLAST.tv ↗", "شاهد على BLAST.tv ↗"],
    "Tickets and venue on BLAST.tv ↗": ["Billets et lieu sur BLAST.tv ↗", "Entradas y sede en BLAST.tv ↗", "Ingressos e local na BLAST.tv ↗", "التذاكر والمكان على BLAST.tv ↗"],
    "Watch and attend": ["Regarder et assister", "Ver y asistir", "Assistir e comparecer", "شاهد واحضر"],
    "A what-if simulation from our ratings. It does not change real results.": ["Une simulation hypothétique à partir de nos notes. Elle ne change pas les vrais résultats.", "Una simulación hipotética con nuestras valoraciones. No cambia los resultados reales.", "Uma simulação hipotética com nossas notas. Não altera os resultados reais.", "محاكاة افتراضية من تقييماتنا. لا تغيّر النتائج الحقيقية."],
    "Start time unknown": ["Heure de début inconnue", "Hora de inicio desconocida", "Horário de início desconhecido", "وقت البدء غير معروف"],
    "Copy link": ["Copier le lien", "Copiar enlace", "Copiar link", "نسخ الرابط"],
    "← Back": ["← Retour", "← Volver", "← Voltar", "← رجوع"],
    "See every tournament": ["Voir tous les tournois", "Ver todos los torneos", "Ver todos os torneios", "عرض كل البطولات"],
    "Scroll sideways to see the later rounds.": ["Faites défiler horizontalement pour voir les tours suivants.", "Desliza en horizontal para ver las rondas posteriores.", "Role para o lado para ver as rodadas seguintes.", "مرّر جانبيًا لرؤية الجولات اللاحقة."],
    "Stats from BLAST.tv. Pts, rating and xG are BLAST values. Demos are inflicted and taken. OT is overtime goals. Game scores are the sum of player goals in those stats.": ["Stats de BLAST.tv. Pts, note et xG sont des valeurs BLAST. Les démolitions sont infligées et subies. OT correspond aux buts en prolongation. Les scores de match sont la somme des buts des joueurs dans ces stats.", "Estadísticas de BLAST.tv. Pts, valoración y xG son valores de BLAST. Las demos son infligidas y recibidas. OT son goles en prórroga. Los marcadores de juego son la suma de goles de los jugadores en esas estadísticas.", "Estatísticas da BLAST.tv. Pts, nota e xG são valores da BLAST. As demos são causadas e sofridas. OT são gols na prorrogação. Os placares de jogo são a soma dos gols dos jogadores nessas estatísticas.", "الإحصائيات من BLAST.tv. النقاط والتقييم وxG قيم من BLAST. التدمير يشمل ما تُسببه وما تتلقاه. OT هي أهداف الوقت الإضافي. نتائج المباريات هي مجموع أهداف اللاعبين في هذه الإحصائيات."],
    "Spoilers are hidden, so the winners list stays covered. Reveal it only if you want to see every champion.": ["Les spoilers sont masqués, la liste des vainqueurs reste donc couverte. Ne l'affichez que si vous voulez voir tous les champions.", "Los spoilers están ocultos, así que la lista de ganadores sigue tapada. Revélala solo si quieres ver a todos los campeones.", "Os spoilers estão ocultos, então a lista de vencedores segue coberta. Revele apenas se quiser ver todos os campeões.", "الحرق محجوب، لذا تبقى قائمة الفائزين مغطاة. اكشفها فقط إذا أردت رؤية كل الأبطال."],
    "Spoilers are on. The winner and scores for this event stay covered until you ask to see them.": ["Les spoilers sont activés. Le vainqueur et les scores de cet événement restent couverts jusqu'à ce que vous demandiez à les voir.", "Los spoilers están activados. El ganador y los marcadores de este evento siguen tapados hasta que pidas verlos.", "Os spoilers estão ativados. O vencedor e os placares deste evento seguem cobertos até você pedir para vê-los.", "الحرق مفعّل. يبقى الفائز ونتائج هذا الحدث مغطاة حتى تطلب رؤيتها."],
    "No future events are published yet. The daily data check adds new BLAST events when they are announced.": ["Aucun événement futur n'est encore publié. La vérification quotidienne des données ajoute les nouveaux événements BLAST dès leur annonce.", "Aún no hay eventos futuros publicados. La comprobación diaria de datos añade nuevos eventos de BLAST cuando se anuncian.", "Nenhum evento futuro publicado ainda. A verificação diária de dados adiciona novos eventos da BLAST quando são anunciados.", "لم تُنشر أحداث مستقبلية بعد. يضيف الفحص اليومي للبيانات أحداث BLAST الجديدة عند الإعلان عنها."],
    "Live matches come first, then today, then the newest days. Times are your local time. Open a match for its game stats.": ["Les matchs en direct viennent d'abord, puis aujourd'hui, puis les jours les plus récents. Les heures sont dans votre heure locale. Ouvrez un match pour ses stats.", "Los partidos en vivo van primero, luego hoy y luego los días más recientes. Las horas están en tu hora local. Abre un partido para ver sus estadísticas.", "As partidas ao vivo vêm primeiro, depois hoje e depois os dias mais recentes. Os horários estão no seu fuso local. Abra uma partida para ver as estatísticas.", "تأتي المباريات المباشرة أولًا ثم اليوم ثم الأيام الأحدث. الأوقات بتوقيتك المحلي. افتح مباراة لإحصائياتها."],
    "Event sections": ["Sections de l'événement", "Secciones del evento", "Seções do evento", "أقسام الحدث"],
    "Close match": ["Fermer le match", "Cerrar partido", "Fechar partida", "إغلاق المباراة"],
    "Open match details": ["Ouvrir les détails du match", "Abrir detalles del partido", "Abrir detalhes da partida", "افتح تفاصيل المباراة"],
    "Next match": ["Match suivant", "Próximo partido", "Próxima partida", "المباراة التالية"],
    "Live match": ["Match en direct", "Partido en vivo", "Partida ao vivo", "مباراة مباشرة"],
    "BLAST score": ["Score BLAST", "Marcador BLAST", "Placar BLAST", "نتيجة BLAST"],
    "Demos inflicted": ["Démolitions infligées", "Demos infligidas", "Demos causadas", "عمليات التدمير المُسبَبة"],
    "Demos taken": ["Démolitions subies", "Demos recibidas", "Demos sofridas", "عمليات التدمير المتلقّاة"],
    "Overtime goals": ["Buts en prolongation", "Goles en prórroga", "Gols na prorrogação", "أهداف الوقت الإضافي"],
    /* ---------- database and team drawer ---------- */
    "Overall": ["Général", "General", "Geral", "الإجمالي"],
    "Avg 2v2": ["Moy. 2v2", "Prom. 2v2", "Méd. 2v2", "متوسط 2v2"],
    "Roster": ["Effectif", "Plantilla", "Elenco", "التشكيلة"],
    "Coach": ["Coach", "Entrenador", "Técnico", "المدرب"],
    "All-time": ["Tous temps", "Histórico", "De todos os tempos", "كل الأوقات"],
    "Series record": ["Bilan en séries", "Récord de series", "Registro de séries", "سجل السلاسل"],
    "Series win %": ["% de victoires en séries", "% de victorias en series", "% de vitórias em séries", "نسبة الفوز في السلاسل %"],
    "Squad OVR": ["OVR de l'effectif", "OVR de la plantilla", "OVR do elenco", "OVR التشكيلة"],
    "Player comparison": ["Comparaison de joueurs", "Comparación de jugadores", "Comparação de jogadores", "مقارنة اللاعبين"],
    "Team comparison": ["Comparaison d'équipes", "Comparación de equipos", "Comparação de equipes", "مقارنة الفرق"],
    "Attributes are graded against the pro field. A player without public match stats keeps a flat profile, so treat those bars as a guide.": ["Les attributs sont notés par rapport au champ pro. Un joueur sans stats de match publiques garde un profil plat, considérez donc ces barres comme un repère.", "Los atributos se gradúan frente al conjunto pro. Un jugador sin estadísticas públicas de partidos mantiene un perfil plano, así que toma esas barras como guía.", "Os atributos são graduados em relação ao grupo pro. Um jogador sem estatísticas públicas de partidas mantém um perfil plano, então veja essas barras como um guia.", "تُقاس السمات مقابل مجموعة المحترفين. اللاعب بلا إحصائيات مباريات منشورة يحتفظ بملف مسطّح، لذا اعتبر تلك الأشرطة إرشادية."],
    "BLAST.tv career totals, all RLCS seasons on record. P numbers are percentiles inside this pro field.": ["Totaux de carrière BLAST.tv, toutes les saisons RLCS enregistrées. Les nombres P sont des percentiles dans ce champ pro.", "Totales de carrera de BLAST.tv, todas las temporadas de RLCS registradas. Los números P son percentiles dentro de este grupo pro.", "Totais de carreira da BLAST.tv, todas as temporadas da RLCS registradas. Os números P são percentis dentro deste grupo pro.", "إجماليات مسيرة BLAST.tv، كل مواسم RLCS المسجلة. أرقام P هي نسب مئوية داخل مجموعة المحترفين."],
    "Loading the RLCS archive…": ["Chargement des archives RLCS…", "Cargando el archivo de RLCS…", "Carregando o arquivo da RLCS…", "جارٍ تحميل أرشيف RLCS…"],
    "Checking the RLCS archive for titles and finals…": ["Vérification des titres et finales dans les archives RLCS…", "Comprobando títulos y finales en el archivo de RLCS…", "Verificando títulos e finais no arquivo da RLCS…", "جارٍ فحص أرشيف RLCS للألقاب والنهائيات…"],
    "Building the team records from the RLCS archive…": ["Construction des bilans d'équipes depuis les archives RLCS…", "Creando los récords de equipos desde el archivo de RLCS…", "Montando os recordes de equipes a partir do arquivo da RLCS…", "جارٍ بناء سجلات الفرق من أرشيف RLCS…"],
    "No career history is recorded for this player.": ["Aucun historique de carrière n'est enregistré pour ce joueur.", "No hay historial de carrera registrado para este jugador.", "Nenhum histórico de carreira registrado para este jogador.", "لا يوجد تاريخ مسيرة مسجل لهذا اللاعب."],
    "No public match stats for this player. Ratings here come from career history and live MMR.": ["Aucune stat de match publique pour ce joueur. Les notes ici viennent de l'historique de carrière et du MMR en direct.", "Sin estadísticas públicas de partidos para este jugador. Las valoraciones aquí salen del historial de carrera y del MMR en vivo.", "Sem estatísticas públicas de partidas para este jogador. As notas aqui vêm do histórico de carreira e do MMR ao vivo.", "لا توجد إحصائيات مباريات منشورة لهذا اللاعب. التقييمات هنا تأتي من تاريخ المسيرة وMMR المباشر."],
    "No public ranked account is linked to this player, so the MMR is unknown. The OVR comes from career results and role.": ["Aucun compte classé public n'est lié à ce joueur, le MMR est donc inconnu. L'OVR vient des résultats de carrière et du rôle.", "No hay ninguna cuenta clasificatoria pública vinculada a este jugador, así que el MMR es desconocido. El OVR sale de los resultados de carrera y del rol.", "Nenhuma conta ranqueada pública está vinculada a este jogador, então o MMR é desconhecido. O OVR vem dos resultados de carreira e da função.", "لا حساب مصنّف عام مرتبط بهذا اللاعب، لذا MMR غير معروف. يأتي OVR من نتائج المسيرة والدور."],
    "No RLCS title or runner-up finish is on record for this player in the archive.": ["Aucun titre RLCS ni place de finaliste n'est enregistré pour ce joueur dans les archives.", "No hay ningún título de RLCS ni subcampeonato registrado para este jugador en el archivo.", "Nenhum título de RLCS nem vice-campeonato registrado para este jogador no arquivo.", "لا لقب RLCS ولا مركز وصيف مسجل لهذا اللاعب في الأرشيف."],
    "Numbers from the same database. Highlighted cells are the better value.": ["Chiffres de la même base. Les cellules surlignées ont la meilleure valeur.", "Cifras de la misma base. Las celdas resaltadas tienen el mejor valor.", "Números do mesmo banco. As células destacadas têm o melhor valor.", "أرقام من القاعدة نفسها. الخلايا المميزة تحمل القيمة الأفضل."],
    "Read from the Rocket League servers. The site refreshes this data every day, so the date above is the last successful check.": ["Lues sur les serveurs de Rocket League. Le site actualise ces données chaque jour, la date ci-dessus est donc le dernier contrôle réussi.", "Leídos de los servidores de Rocket League. El sitio actualiza estos datos cada día, así que la fecha de arriba es la última comprobación correcta.", "Lidos dos servidores de Rocket League. O site atualiza esses dados todo dia, então a data acima é a última verificação bem-sucedida.", "تُقرأ من خوادم Rocket League. يحدّث الموقع هذه البيانات كل يوم، لذا التاريخ أعلاه هو آخر فحص ناجح."],
    "The RLCS archive could not load. Player records still work. Try again.": ["Les archives RLCS ne se sont pas chargées. Les fiches des joueurs fonctionnent toujours. Réessayez.", "El archivo de RLCS no se pudo cargar. Las fichas de jugadores siguen funcionando. Inténtalo de nuevo.", "O arquivo da RLCS não carregou. Os registros dos jogadores continuam funcionando. Tente novamente.", "تعذّر تحميل أرشيف RLCS. سجلات اللاعبين ما زالت تعمل. حاول مرة أخرى."],
    "Titles and series come from the RLCS archive. Dash means no value on record.": ["Les titres et les séries viennent des archives RLCS. Un tiret signifie aucune valeur enregistrée.", "Los títulos y las series vienen del archivo de RLCS. Un guion significa que no hay valor registrado.", "Títulos e séries vêm do arquivo da RLCS. Um traço significa que não há valor registrado.", "الألقاب والسلاسل تأتي من أرشيف RLCS. الشرطة تعني عدم وجود قيمة مسجلة."],
    "estimated season": ["saison estimée", "temporada estimada", "temporada estimada", "موسم مقدّر"],
    "Close profile": ["Fermer le profil", "Cerrar perfil", "Fechar perfil", "إغلاق الملف"],
    "Profile sections": ["Sections du profil", "Secciones del perfil", "Seções do perfil", "أقسام الملف"],
    "Show this team in the Players view": ["Afficher cette équipe dans la vue Joueurs", "Mostrar este equipo en la vista de jugadores", "Mostrar esta equipe na visão de jogadores", "اعرض هذا الفريق في عرض اللاعبين"],
    "Compare teams": ["Comparer des équipes", "Comparar equipos", "Comparar equipes", "مقارنة الفرق"],

    /* ---------- team page ---------- */
    "Best finish": ["Meilleure place", "Mejor puesto", "Melhor colocação", "أفضل مركز"],
    "By season": ["Par saison", "Por temporada", "Por temporada", "حسب الموسم"],
    "Choose a team": ["Choisir une équipe", "Elegir un equipo", "Escolher uma equipe", "اختر فريقًا"],
    "Finals": ["Finales", "Finales", "Finais", "النهائيات"],
    "Game diff": ["Diff. de parties", "Dif. de juegos", "Dif. de jogos", "فارق الجولات"],
    "Head to head": ["Face-à-face", "Cara a cara", "Confronto direto", "المواجهة المباشرة"],
    "Honours": ["Palmarès", "Palmarés", "Títulos", "الألقاب"],
    "Last meeting": ["Dernière rencontre", "Último enfrentamiento", "Último confronto", "آخر مواجهة"],
    "Maps": ["Maps", "Mapas", "Mapas", "الخرائط"],
    "No decided series against a known opponent yet.": ["Aucune série terminée contre un adversaire connu pour le moment.", "Aún no hay series decididas contra un rival conocido.", "Ainda não há séries decididas contra um adversário conhecido.", "لا سلاسل محسومة ضد خصم معروف بعد."],
    "No events for this team in the database.": ["Aucun événement pour cette équipe dans la base.", "Ningún evento para este equipo en la base.", "Nenhum evento para esta equipe no banco.", "لا أحداث لهذا الفريق في القاعدة."],
    "No events match these filters.": ["Aucun événement ne correspond à ces filtres.", "Ningún evento coincide con estos filtros.", "Nenhum evento corresponde a estes filtros.", "لا أحداث تطابق هذه المرشحات."],
    "No finished matches for this team in the database.": ["Aucun match terminé pour cette équipe dans la base.", "Ningún partido finalizado para este equipo en la base.", "Nenhuma partida concluída para esta equipe no banco.", "لا مباريات مكتملة لهذا الفريق في القاعدة."],
    "No matches in the database for this team. Check the spelling or search for another team.": ["Aucun match dans la base pour cette équipe. Vérifiez l'orthographe ou cherchez une autre équipe.", "No hay partidos en la base para este equipo. Comprueba la ortografía o busca otro equipo.", "Não há partidas no banco para esta equipe. Confira a grafia ou procure outra equipe.", "لا مباريات في القاعدة لهذا الفريق. تحقق من التهجئة أو ابحث عن فريق آخر."],
    "No matching teams.": ["Aucune équipe correspondante.", "Ningún equipo coincide.", "Nenhuma equipe correspondente.", "لا فرق مطابقة."],
    "No results match these filters.": ["Aucun résultat ne correspond à ces filtres.", "Ningún resultado coincide con estos filtros.", "Nenhum resultado corresponde a estes filtros.", "لا نتائج تطابق هذه المرشحات."],
    "No seasons in the database for this team.": ["Aucune saison dans la base pour cette équipe.", "No hay temporadas en la base para este equipo.", "Não há temporadas no banco para esta equipe.", "لا مواسم في القاعدة لهذا الفريق."],
    "No teams are available.": ["Aucune équipe disponible.", "No hay equipos disponibles.", "Nenhuma equipe disponível.", "لا فرق متاحة."],
    "No titles or runner-up finishes in the archive.": ["Aucun titre ni place de finaliste dans les archives.", "Sin títulos ni subcampeonatos en el archivo.", "Sem títulos nem vice-campeonatos no arquivo.", "لا ألقاب ولا مراكز وصيف في الأرشيف."],
    "Recent results": ["Résultats récents", "Resultados recientes", "Resultados recentes", "النتائج الأخيرة"],
    "Result": ["Résultat", "Resultado", "Resultado", "النتيجة"],
    "Roster not published.": ["Effectif non publié.", "Plantilla no publicada.", "Elenco não publicado.", "التشكيلة غير منشورة."],
    "Runner-up": ["Finaliste", "Subcampeón", "Vice-campeão", "الوصيف"],
    "Search an opponent": ["Rechercher un adversaire", "Buscar un rival", "Pesquisar um adversário", "ابحث عن خصم"],
    "Search for any team on the page, or pick one of the current teams.": ["Cherchez n'importe quelle équipe sur la page, ou choisissez l'une des équipes actuelles.", "Busca cualquier equipo en la página o elige uno de los equipos actuales.", "Pesquise qualquer equipe na página ou escolha uma das equipes atuais.", "ابحث عن أي فريق في الصفحة، أو اختر أحد الفرق الحالية."],
    "Series and win % count decided series only. Best finish uses a published champion, runner-up or placement, then the round the team went out in.": ["Les séries et le % de victoires ne comptent que les séries terminées. La meilleure place utilise un champion, un finaliste ou une place publiés, puis le tour de sortie de l'équipe.", "Las series y el % de victorias solo cuentan series decididas. El mejor puesto usa campeón, subcampeón o colocación publicados y luego la ronda en que cayó el equipo.", "As séries e o % de vitórias contam apenas séries decididas. A melhor colocação usa campeão, vice-campeão ou colocação publicados e depois a rodada em que a equipe saiu.", "تُحتسب السلاسل ونسبة الفوز للسلاسل المحسومة فقط. أفضل مركز يستخدم بطلًا أو وصيفًا أو ترتيبًا منشورًا، ثم الجولة التي خرج منها الفريق."],
    "Share team": ["Partager l'équipe", "Compartir equipo", "Compartilhar equipe", "مشاركة الفريق"],
    "Team data did not load": ["Les données de l'équipe ne se sont pas chargées", "Los datos del equipo no se cargaron", "Os dados da equipe não carregaram", "لم تُحمَّل بيانات الفريق"],
    "Team details not found": ["Détails de l'équipe introuvables", "Detalles del equipo no encontrados", "Detalhes da equipe não encontrados", "تفاصيل الفريق غير موجودة"],
    "The team database script is missing. Reload the page, or return to": ["Le script de la base d'équipes est manquant. Rechargez la page, ou retournez à", "Falta el script de la base de equipos. Recarga la página o vuelve a", "O script do banco de equipes está faltando. Recarregue a página ou volte para", "ملف قاعدة الفرق مفقود. أعد تحميل الصفحة أو ارجع إلى"],
    "Titles": ["Titres", "Títulos", "Títulos", "الألقاب"],
    "Team record": ["Bilan de l'équipe", "Récord del equipo", "Registro da equipe", "سجل الفريق"],
    "Record by season": ["Bilan par saison", "Récord por temporada", "Registro por temporada", "السجل حسب الموسم"],
    "tournaments": ["tournois", "torneos", "torneios", "البطولات"],

    /* ---------- following and calendar ---------- */
    "Add to calendar": ["Ajouter au calendrier", "Añadir al calendario", "Adicionar ao calendário", "أضف إلى التقويم"],
    "Follow a team and its upcoming events will be added here too.": ["Suivez une équipe et ses prochains événements seront ajoutés ici aussi.", "Sigue a un equipo y sus próximos eventos se añadirán aquí también.", "Siga uma equipe e os próximos eventos dela também aparecerão aqui.", "تابع فريقًا وستُضاف أحداثه القادمة هنا أيضًا."],
    "Get reminders for upcoming events and for the teams you follow. Calendar files (.ics) work with Google Calendar, Apple Calendar and Outlook. They are built in this browser from public event dates.": ["Recevez des rappels pour les événements à venir et pour les équipes que vous suivez. Les fichiers de calendrier (.ics) marchent avec Google Calendar, Apple Calendar et Outlook. Ils sont créés dans ce navigateur à partir des dates publiques des événements.", "Recibe recordatorios de los próximos eventos y de los equipos que sigues. Los archivos de calendario (.ics) funcionan con Google Calendar, Apple Calendar y Outlook. Se crean en este navegador con las fechas públicas de los eventos.", "Receba lembretes dos próximos eventos e das equipes que você segue. Arquivos de calendário (.ics) funcionam com Google Calendar, Apple Calendar e Outlook. Eles são criados neste navegador a partir das datas públicas dos eventos.", "احصل على تذكيرات بالأحداث القادمة وبالفرق التي تتابعها. ملفات التقويم (.ics) تعمل مع Google Calendar وApple Calendar وOutlook. تُنشأ في هذا المتصفح من تواريخ الأحداث العامة."],
    "Loading event dates…": ["Chargement des dates des événements…", "Cargando fechas de eventos…", "Carregando datas dos eventos…", "جارٍ تحميل تواريخ الأحداث…"],
    "No upcoming events are listed yet.": ["Aucun événement à venir n'est encore listé.", "Aún no hay eventos próximos listados.", "Nenhum evento futuro listado ainda.", "لا أحداث قادمة مدرجة بعد."],
    "No upcoming events list your followed teams yet. Teams for the next events are published later — use “Add all upcoming events” to keep the dates.": ["Aucun événement à venir ne liste encore vos équipes suivies. Les équipes des prochains événements sont publiées plus tard — utilisez « Ajouter tous les événements à venir » pour garder les dates.", "Aún no hay eventos próximos que listen a tus equipos seguidos. Los equipos de los próximos eventos se publican más tarde; usa «Añadir todos los eventos próximos» para guardar las fechas.", "Nenhum evento futuro lista suas equipes seguidas ainda. As equipes dos próximos eventos são publicadas depois — use “Adicionar todos os próximos eventos” para guardar as datas.", "لا أحداث قادمة تذكر فرقك المتابَعة بعد. تُنشر فرق الأحداث القادمة لاحقًا — استخدم «أضف كل الأحداث القادمة» للاحتفاظ بالتواريخ."],
    "Press Follow and they appear in your list.": ["Appuyez sur Suivre et ils apparaissent dans votre liste.", "Pulsa Seguir y aparecerán en tu lista.", "Pressione Seguir e eles aparecem na sua lista.", "اضغط «تابع» ليظهروا في قائمتك."],
    "Reminders are .ics calendar files built in this browser from public event dates. They work with Google Calendar, Apple Calendar and Outlook.": ["Les rappels sont des fichiers de calendrier .ics créés dans ce navigateur à partir des dates publiques des événements. Ils marchent avec Google Calendar, Apple Calendar et Outlook.", "Los recordatorios son archivos de calendario .ics creados en este navegador con las fechas públicas de los eventos. Funcionan con Google Calendar, Apple Calendar y Outlook.", "Os lembretes são arquivos de calendário .ics criados neste navegador com as datas públicas dos eventos. Funcionam com Google Calendar, Apple Calendar e Outlook.", "التذكيرات ملفات تقويم .ics تُنشأ في هذا المتصفح من تواريخ الأحداث العامة. تعمل مع Google Calendar وApple Calendar وOutlook."],
    "Show upcoming events and calendar options": ["Afficher les événements à venir et les options de calendrier", "Mostrar próximos eventos y opciones de calendario", "Mostrar próximos eventos e opções de calendário", "اعرض الأحداث القادمة وخيارات التقويم"],
    "Suggested teams": ["Équipes suggérées", "Equipos sugeridos", "Equipes sugeridas", "فرق مقترحة"],

    /* ---------- simulator, live OCR and stats scripts ---------- */
    "Most common series scores": ["Scores de série les plus fréquents", "Marcadores de serie más comunes", "Placares de série mais comuns", "نتائج السلاسل الأكثر شيوعًا"],
    "No earlier matches to show.": ["Aucun match antérieur à afficher.", "No hay partidos anteriores que mostrar.", "Nenhuma partida anterior para mostrar.", "لا مباريات سابقة للعرض."],
    "No teams found in this bracket.": ["Aucune équipe trouvée dans ce tableau.", "No se encontraron equipos en este cuadro.", "Nenhuma equipe encontrada nesta chave.", "لم تُعثر على فرق في هذا الجدول."],
    "The final teams are not known yet, so no sample final can be shown.": ["Les équipes finalistes ne sont pas encore connues, aucune finale d'exemple ne peut être montrée.", "Aún no se conocen los equipos finalistas, así que no se puede mostrar una final de ejemplo.", "As equipes finalistas ainda não são conhecidas, então não dá para mostrar uma final de exemplo.", "الفريقان المتأهلان للنهائي غير معروفين بعد، لذا لا يمكن عرض نهائي تجريبي."],
    "all matches are complete — try “The start” to replay the bracket": ["tous les matchs sont terminés — essayez « Le début » pour rejouer le tableau", "todos los partidos están completados — prueba «El inicio» para volver a simular el cuadro", "todas as partidas estão concluídas — tente “O início” para rejogar a chave", "كل المباريات مكتملة — جرّب «البداية» لإعادة تشغيل الجدول"],
    "Turn off live OCR": ["Désactiver l'OCR en direct", "Desactivar OCR en vivo", "Desligar OCR ao vivo", "إيقاف OCR المباشر"],
    "Series score": ["Score de la série", "Marcador de la serie", "Placar da série", "نتيجة السلسلة"],
    "Waiting for kick-off": ["En attente du coup d'envoi", "Esperando el saque inicial", "Aguardando o pontapé inicial", "بانتظار انطلاق المباراة"],
    "Series score awaiting BLAST": ["Score de la série en attente de BLAST", "Marcador de la serie esperando a BLAST", "Placar da série aguardando a BLAST", "نتيجة السلسلة بانتظار BLAST"],
    "Final": ["Final", "Final", "Final", "نهائي"],
    "Off": ["Désactivé", "Desactivado", "Desligado", "متوقف"],
    "Feed": ["Flux", "Feed", "Feed", "التغذية"],
    "OCR reads a series win": ["L'OCR lit une victoire de série", "El OCR lee una victoria de serie", "O OCR lê uma vitória de série", "يقرأ OCR فوزًا في السلسلة"],
    "No completed series for this team in the current filter.": ["Aucune série terminée pour cette équipe avec le filtre actuel.", "No hay series completadas para este equipo con el filtro actual.", "Nenhuma série concluída para esta equipe no filtro atual.", "لا سلاسل مكتملة لهذا الفريق في التصفية الحالية."],
    "No completed series match these filters.": ["Aucune série terminée ne correspond à ces filtres.", "Ninguna serie completada coincide con estos filtros.", "Nenhuma série concluída corresponde a estes filtros.", "لا سلاسل مكتملة تطابق هذه المرشحات."],
    "Qualifying cut": ["Limite de qualification", "Corte de clasificación", "Corte de classificação", "حد التأهل"],
    "pts": ["pts", "pts", "pts", "نقطة"],
    "The official RLCS season leaderboard. Pick a stage and a region. Points come from the public source and are never estimated.": ["Le classement officiel de la saison RLCS. Choisissez une phase et une région. Les points viennent de la source publique et ne sont jamais estimés.", "La clasificación oficial de la temporada de RLCS. Elige una fase y una región. Los puntos vienen de la fuente pública y nunca se estiman.", "A classificação oficial da temporada da RLCS. Escolha uma fase e uma região. Os pontos vêm da fonte pública e nunca são estimados.", "الترتيب الرسمي لموسم RLCS. اختر مرحلة ومنطقة. النقاط تأتي من المصدر العام ولا تُقدَّر أبدًا."],
    "Open source ↗": ["Ouvrir la source ↗", "Abrir la fuente ↗", "Abrir a fonte ↗", "افتح المصدر ↗"],
    "Source: the public RLCS leaderboard. Every row is a team the source lists on its leaderboard. Points are never estimated.": ["Source : le classement public RLCS. Chaque ligne est une équipe listée par la source sur son classement. Les points ne sont jamais estimés.", "Fuente: la clasificación pública de RLCS. Cada fila es un equipo que la fuente incluye en su clasificación. Los puntos nunca se estiman.", "Fonte: a classificação pública da RLCS. Cada linha é uma equipe listada pela fonte em sua classificação. Os pontos nunca são estimados.", "المصدر: جدول RLCS العام. كل صف فريق تدرجه المصادر في جدولها. لا تُقدَّر النقاط أبدًا."],
    "Series win rate needs at least 20 decided series. Events count a team once per event it entered. Missing values are left out, never shown as zero.": ["Le taux de victoire en séries demande au moins 20 séries terminées. Les événements comptent une équipe une fois par événement disputé. Les valeurs manquantes sont omises, jamais affichées comme zéro.", "El % de victorias en series necesita al menos 20 series decididas. Los eventos cuentan a un equipo una vez por evento disputado. Los valores que faltan se omiten, nunca se muestran como cero.", "A taxa de vitórias em séries precisa de pelo menos 20 séries decididas. Os eventos contam uma equipe uma vez por evento disputado. Valores ausentes são omitidos, nunca mostrados como zero.", "تحتاج نسبة الفوز في السلاسل إلى 20 سلسلة محسومة على الأقل. تُحتسب الفرق مرة واحدة في كل حدث شاركت فيه. القيم الناقصة تُحذف ولا تظهر كصفر أبدًا."],
    "Level on points at the qualifying cut": ["À égalité de points à la limite de qualification", "Igualado a puntos en el corte de clasificación", "Empatado em pontos no corte de classificação", "متعادل في النقاط عند حد التأهل"],
    "Tie": ["Égalité", "Empate", "Empate", "تعادل"],
    ", and press": [", et appuyez sur", ", y pulsa", ", e pressione", "، واضغط"],
    "See the market ↗": ["Voir le marché ↗", "Ver el mercado ↗", "Ver o mercado ↗", "شاهد السوق ↗"],
    "This event": ["Cet événement", "Este evento", "Este evento", "هذا الحدث"],
    "LIVE": ["EN DIRECT", "EN VIVO", "AO VIVO", "مباشر"],
    "Pts": ["Pts", "Pts", "Pts", "نقاط"]

  };

  /* Context overrides: the same English word can mean different things in different places. */
  var CTX_RULES = [
    { sel: '.rtp-followbtn', map: { 'Following': ['Suivi', 'Siguiendo', 'Seguindo', 'متابَع'] } },
    { sel: '.rtp-followlink', map: { 'Following': ['Abonnements', 'Siguiendo', 'Seguindo', 'المتابعة'] } }
  ];

  /* Sentence patterns that carry changing data. Values are [fr, es, pt-BR, ar]; $1 is the capture. */
  var PATTERNS = [
    { re: /^Stop following (.+)$/, v: ['Ne plus suivre $1', 'Dejar de seguir a $1', 'Deixar de seguir $1', 'إلغاء متابعة $1'] },
    { re: /^Data updated (\d{4}-\d{2}-\d{2})\. A blank value means the source does not publish it\.$/, v: ['Données mises à jour le $1. Une valeur vide signifie que la source ne la publie pas.', 'Datos actualizados el $1. Un valor vacío significa que la fuente no lo publica.', 'Dados atualizados em $1. Um valor em branco significa que a fonte não o publica.', 'آخر تحديث للبيانات: $1. القيمة الفارغة تعني أن المصدر لا ينشرها.'] },
    { re: /^Data updated (\d{4}-\d{2}-\d{2})$/, v: ['Données mises à jour le $1', 'Datos actualizados el $1', 'Dados atualizados em $1', 'آخر تحديث للبيانات: $1'] },
    { re: /^Up (\d+) since (\d+) days ago$/, v: ['En hausse de $1 depuis $2 jours', 'Sube $1 desde hace $2 días', 'Sobe $1 desde $2 dias atrás', 'صعد $1 منذ $2 يومًا'] },
    { re: /^Down (\d+) since (\d+) days ago$/, v: ['En baisse de $1 depuis $2 jours', 'Baja $1 desde hace $2 días', 'Cai $1 desde $2 dias atrás', 'هبط $1 منذ $2 يومًا'] },
    { re: /^No change in the last (\d+) days$/, v: ['Aucun changement depuis $1 jours', 'Sin cambios en los últimos $1 días', 'Sem mudança nos últimos $1 dias', 'لا تغيير في آخر $1 يومًا'] },
    { re: /^Compare \((\d+)\)$/, v: ['Comparer ($1)', 'Comparar ($1)', 'Comparar ($1)', 'مقارنة ($1)'] },
    { re: /^Compare (.+)$/, v: ['Comparer $1', 'Comparar $1', 'Comparar $1', 'قارن $1'] },
    { re: /^Open (.+) team page$/, v: ['Ouvrir la page de $1', 'Abrir la página de $1', 'Abrir a página de $1', 'افتح صفحة $1'] },
    { re: /^Show (.+) players$/, v: ['Afficher les joueurs de $1', 'Mostrar jugadores de $1', 'Mostrar jogadores de $1', 'اعرض لاعبي $1'] },
    { re: /^Add (.+) to calendar$/, v: ['Ajouter $1 au calendrier', 'Añadir $1 al calendario', 'Adicionar $1 ao calendário', 'أضف $1 إلى التقويم'] },
    { re: /^Speed (.+)$/, v: ['Vitesse $1', 'Velocidad $1', 'Velocidade $1', 'السرعة $1'] },
    { re: /^Show more events \((\d+) left\)$/, v: ['Afficher plus d\'événements ($1 restants)', 'Mostrar más eventos ($1 restantes)', 'Mostrar mais eventos ($1 restantes)', 'عرض المزيد من الأحداث (بقي $1)'] },
    { re: /^Click again to clear (\d+) picks?$/, v: ['Cliquez à nouveau pour effacer ($1)', 'Pulsa otra vez para borrar ($1)', 'Pressione de novo para limpar ($1)', 'اضغط مرة أخرى للمسح ($1)'] },
    { re: /^Pick saved: (.+)\.$/, v: ['Choix enregistré : $1.', 'Elección guardada: $1.', 'Palpite salvo: $1.', 'تم حفظ الاختيار: $1.'] },
    { re: /^Pick saved \((.+)\) · result hidden$/, v: ['Choix enregistré ($1) · résultat masqué', 'Elección guardada ($1) · resultado oculto', 'Palpite salvo ($1) · resultado oculto', 'تم حفظ الاختيار ($1) · النتيجة محجوبة'] },
    { re: /^Correct pick · \+(\d+) points$/, v: ['Bon pronostic · +$1 points', 'Acierto · +$1 puntos', 'Acerto · +$1 pontos', 'توقع صحيح · +$1 نقاط'] },
    { re: /^Season (\d{4}(?:-\d{2,4})?)$/, v: ['Saison $1', 'Temporada $1', 'Temporada $1', 'موسم $1'] },
    { re: /^Loading (\d+) events\. This runs once per visit\.$/, v: ['Chargement de $1 événements. Cela ne se produit qu\'une fois par visite.', 'Cargando $1 eventos. Esto se ejecuta una vez por visita.', 'Carregando $1 eventos. Isso roda uma vez por visita.', 'جارٍ تحميل $1 حدثًا. يحدث هذا مرة واحدة في كل زيارة.'] },
    { re: /^Sort by (.+)$/, v: ['Trier par $1', 'Ordenar por $1', 'Ordenar por $1', 'ترتيب حسب $1'] },
    { re: /^Open (.+) in the pro database$/, v: ['Ouvrir $1 dans la base de joueurs pro', 'Abrir $1 en la base de datos pro', 'Abrir $1 no banco de dados pro', 'افتح $1 في قاعدة بيانات المحترفين'] },
    { re: /^Country code (.+)$/, v: ['Code pays $1', 'Código de país $1', 'Código de país $1', 'رمز الدولة $1'] },
    { re: /^Reading (\d+) events for titles and series records\.$/, v: ['Lecture de $1 événements pour les titres et les bilans de séries.', 'Leyendo $1 eventos para títulos y récords de series.', 'Lendo $1 eventos para títulos e registros de séries.', 'جارٍ قراءة $1 حدثًا للألقاب وسجلات السلاسل.'] },
    { re: /^Top (\d+) qualify$/, v: ['Les $1 premiers se qualifient', 'Se clasifican los $1 primeros', 'Os $1 primeiros se classificam', 'يتأهل أفضل $1'] },
    { re: /^Top (\d+) qualify · (\d+)-way tie at #(\d+)$/, v: ['Les $1 premiers se qualifient · égalité à $2 au #$3', 'Se clasifican los $1 primeros · empate de $2 en el n.º $3', 'Os $1 primeiros se classificam · empate de $2 no nº $3', 'يتأهل أفضل $1 · تعادل بين $2 عند المركز #$3'] },
    { re: /^Top (\d+) qualify \((\d+)-way tie at #(\d+)\)$/, v: ['Les $1 premiers se qualifient (égalité à $2 au #$3)', 'Se clasifican los $1 primeros (empate de $2 en el n.º $3)', 'Os $1 primeiros se classificam (empate de $2 no nº $3)', 'يتأهل أفضل $1 (تعادل بين $2 عند المركز #$3)'] },
    { re: /^(\d+) slots across (\d+) regions$/, v: ['$1 places dans $2 régions', '$1 plazas en $2 regiones', '$1 vagas em $2 regiões', '$1 مقعدًا عبر $2 مناطق'] },
    { re: /^Showing (\d+) of (\d+) events · (\d+) picked$/, v: ['Affichage : $1 sur $2 événements · choix : $3', 'Mostrando $1 de $2 eventos · elegidos: $3', 'Mostrando $1 de $2 eventos · escolhidos: $3', 'عرض $1 من $2 حدثًا · المختار: $3'] },
    { re: /^(\d+) events? · (\d+) picked$/, v: ['Événements : $1 · choix : $2', 'Eventos: $1 · elegidos: $2', 'Eventos: $1 · escolhidos: $2', 'الأحداث: $1 · المختار: $2'] },
    { re: /^(\d+) picks? saved on this device\. Reveal results to see your score\.$/, v: ['Choix enregistrés sur cet appareil : $1. Affichez les résultats pour voir votre score.', 'Elecciones guardadas en este dispositivo: $1. Revela los resultados para ver tu puntuación.', 'Escolhas salvas neste dispositivo: $1. Revele os resultados para ver sua pontuação.', 'الاختيارات المحفوظة على هذا الجهاز: $1. أظهر النتائج لرؤية نقاطك.'] },
    { re: /^Score: (\d+) points? · (\d+) correct of (\d+) scored picks? · (\d+) picks? saved\.$/, v: ['Score : $1 · $2 bons sur $3 pronostics notés · $4 choix enregistrés.', 'Puntuación: $1 · $2 acertados de $3 pronósticos puntuados · $4 elecciones guardadas.', 'Pontuação: $1 · $2 certos de $3 palpites pontuados · $4 escolhas salvas.', 'النقاط: $1 · $2 صحيحة من $3 توقعات محتسبة · $4 اختيارات محفوظة.'] },
    { re: /^Copied (\d+) picks? to the clipboard\.$/, v: ['$1 choix copiés dans le presse-papiers.', '$1 elecciones copiadas al portapapeles.', '$1 escolhas copiadas para a área de transferência.', 'تم نسخ $1 اختيارات إلى الحافظة.'] },
    { re: /^(\d+) teams$/, v: ['$1 équipes', '$1 equipos', '$1 equipes', '$1 فرق'] },
    { re: /^(\d+) live · (\d+) upcoming$/, v: ['$1 en direct · $2 à venir', '$1 en vivo · $2 próximos', '$1 ao vivo · $2 próximos', '$1 مباشر · $2 قادم'] }
  ];

  var SKIP_TAGS = { SCRIPT: 1, STYLE: 1, NOSCRIPT: 1, TEXTAREA: 1, CODE: 1, PRE: 1, KBD: 1, SAMP: 1, SVG: 1, MATH: 1, CANVAS: 1, TEMPLATE: 1 };
  var ATTRS = ['placeholder', 'title', 'aria-label', 'alt'];
  var WS_RE = /^(\s*)([\s\S]*?)(\s*)$/;
  var LETTER_RE = /[A-Za-z]/;

  var current = 'en';
  var suppress = false;
  var textRec = new WeakMap();
  var attrRec = new WeakMap();
  var queueNodes = [];
  var queueAttrs = [];
  var timer = 0;
  var observer = null;

  function has(obj, key) { return Object.prototype.hasOwnProperty.call(obj, key); }

  function readLang() {
    try {
      var v = localStorage.getItem(STORE_KEY);
      return LANGS.indexOf(v) >= 0 ? v : 'en';
    } catch (e) { return 'en'; }
  }
  function saveLang(code) {
    try { localStorage.setItem(STORE_KEY, code); } catch (e) { /* storage blocked */ }
  }

  function lookup(src, el) {
    if (current === 'en') return null;
    var idx = LANG_INDEX[current];
    if (el && el.closest) {
      for (var i = 0; i < CTX_RULES.length; i++) {
        var rule = CTX_RULES[i];
        if (has(rule.map, src) && el.closest(rule.sel)) return rule.map[src][idx];
      }
    }
    if (has(TABLE, src)) return TABLE[src][idx];
    for (var j = 0; j < PATTERNS.length; j++) {
      var m = PATTERNS[j].re.exec(src);
      if (m) {
        return PATTERNS[j].v[idx].replace(/\$(\d+)/g, function (all, n) {
          return m[Number(n)] != null ? m[Number(n)] : all;
        });
      }
    }
    return null;
  }

  function skipEl(el) {
    if (!el || el.nodeType !== 1) return true;
    if (SKIP_TAGS[el.tagName]) return true;
    if (el.id === 'rtpLangSelect') return true;
    if (el.closest && el.closest('#rtpLangSelect, [data-no-i18n], .notranslate, [translate="no"]')) return true;
    return false;
  }

  /* ---------- text nodes ---------- */
  function applyTextNode(node) {
    var val = node.nodeValue;
    if (!val) return;
    var parent = node.parentNode;
    if (!parent || parent.nodeType !== 1 || skipEl(parent)) return;

    var rec = textRec.get(node);
    var valid = !!(rec && val === rec.applied);
    var src, lead, core, trail;

    if (valid) {
      src = rec.src; lead = rec.lead; trail = rec.trail;
    } else {
      var m = WS_RE.exec(val);
      lead = m[1]; core = m[2]; trail = m[3];
      if (!core) return;
      var norm = core.replace(/\s+/g, ' ');
      if (norm.length > 600) return;
      src = norm;
    }

    if (current === 'en') {
      if (!valid) return;
      var restored = lead + src + trail;
      if (val !== restored) node.nodeValue = restored;
      textRec.set(node, { src: src, lead: lead, trail: trail, applied: restored });
      return;
    }

    if (!LETTER_RE.test(src)) {
      if (valid) {
        var plain = lead + src + trail;
        if (val !== plain) node.nodeValue = plain;
        textRec.set(node, { src: src, lead: lead, trail: trail, applied: plain });
      }
      return;
    }

    var tr = lookup(src, parent);
    if (tr == null) {
      if (valid) {
        var back = lead + src + trail;
        if (val !== back) node.nodeValue = back;
        textRec.set(node, { src: src, lead: lead, trail: trail, applied: back });
      }
      return;
    }
    var out = lead + tr + trail;
    if (val !== out) node.nodeValue = out;
    textRec.set(node, { src: src, lead: lead, trail: trail, applied: out });
  }

  function scanTextRoot(root) {
    if (!root || !document.createTreeWalker) return;
    if (root.nodeType === 3) { applyTextNode(root); return; }
    var walker = document.createTreeWalker(root, 4 /* NodeFilter.SHOW_TEXT */, null, false);
    var node;
    while ((node = walker.nextNode())) applyTextNode(node);
  }

  /* ---------- attributes ---------- */
  function applyAttr(el, attr) {
    if (skipEl(el)) return;
    var val = el.getAttribute(attr);
    if (val == null || val === '') return;
    var recs = attrRec.get(el);
    var rec = recs && recs[attr];

    if (!rec) {
      if (current === 'en') return;
      var src0 = val.trim();
      if (!src0 || !LETTER_RE.test(src0)) return;
      var tr0 = lookup(src0, el);
      if (tr0 == null || tr0 === val) return;
      el.setAttribute(attr, tr0);
      if (!recs) { recs = {}; attrRec.set(el, recs); }
      recs[attr] = { src: src0, applied: tr0 };
      return;
    }

    var src = val === rec.applied ? rec.src : val.trim();
    var out;
    if (current === 'en') out = src;
    else {
      var tr = lookup(src, el);
      out = tr == null ? src : tr;
    }
    if (out !== val) el.setAttribute(attr, out);
    recs[attr] = { src: src, applied: out };
  }

  function scanAttrRoot(root) {
    if (!root || !root.querySelectorAll) return;
    var sel = '[placeholder], [title], [aria-label], [alt]';
    var list = root.querySelectorAll(sel);
    for (var i = 0; i < list.length; i++) {
      var el = list[i];
      for (var a = 0; a < ATTRS.length; a++) {
        if (el.hasAttribute(ATTRS[a])) applyAttr(el, ATTRS[a]);
      }
    }
  }

  /* ---------- whole page ---------- */
  function applyAll() {
    if (!document.body) return;
    suppress = true;
    try {
      scanTextRoot(document.body);
      scanAttrRoot(document);
    } finally {
      suppress = false;
    }
  }

  function clearQueue() {
    if (timer) { clearTimeout(timer); timer = 0; }
    queueNodes.length = 0;
    queueAttrs.length = 0;
  }

  function flush() {
    timer = 0;
    if (current === 'en') { queueNodes.length = 0; queueAttrs.length = 0; return; }
    var nodes = queueNodes.splice(0, queueNodes.length);
    var attrs = queueAttrs.splice(0, queueAttrs.length);
    suppress = true;
    try {
      for (var i = 0; i < nodes.length; i++) {
        var n = nodes[i];
        if (!n || !n.isConnected) continue;
        if (n.nodeType === 1) {
          scanTextRoot(n);
          scanAttrRoot(n);
          for (var a = 0; a < ATTRS.length; a++) if (n.hasAttribute && n.hasAttribute(ATTRS[a])) applyAttr(n, ATTRS[a]);
        } else if (n.nodeType === 3) {
          applyTextNode(n);
        }
      }
      for (var j = 0; j < attrs.length; j++) {
        var pair = attrs[j];
        if (pair[0] && pair[0].isConnected) applyAttr(pair[0], pair[1]);
      }
    } finally {
      suppress = false;
    }
  }

  function queueFlush() {
    if (timer) return;
    timer = setTimeout(flush, 50);
  }

  function onMutations(mutations) {
    if (current === 'en' || suppress) return;
    var added = false;
    for (var i = 0; i < mutations.length; i++) {
      var m = mutations[i];
      if (m.type === 'childList') {
        for (var k = 0; k < m.addedNodes.length; k++) {
          var n = m.addedNodes[k];
          if (n.nodeType === 1 || n.nodeType === 3) { queueNodes.push(n); added = true; }
        }
      } else if (m.type === 'characterData') {
        if (m.target && m.target.nodeType === 3) { queueNodes.push(m.target); added = true; }
      } else if (m.type === 'attributes' && m.attributeName) {
        queueAttrs.push([m.target, m.attributeName]);
        added = true;
      }
    }
    if (added) queueFlush();
  }

  function startObserver() {
    if (observer || typeof MutationObserver === 'undefined' || !document.documentElement) return;
    try {
      observer = new MutationObserver(onMutations);
      observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        characterData: true,
        attributes: true,
        attributeFilter: ATTRS
      });
    } catch (e) { observer = null; }
  }

  /* ---------- language picker and document chrome ---------- */
  function updateChrome() {
    var html = document.documentElement;
    if (current === 'ar') html.setAttribute('dir', 'rtl');
    else if (current === 'en') html.removeAttribute('dir');
    else html.setAttribute('dir', 'ltr');
    if (current === 'en') html.setAttribute('lang', 'en');
    else html.setAttribute('lang', current);
    var sel = document.getElementById('rtpLangSelect');
    if (sel) {
      sel.value = current;
      var label = CHROME_LABEL[current] || 'Language';
      sel.setAttribute('aria-label', label);
      sel.setAttribute('title', label);
    }
  }

  function mountPicker() {
    if (document.getElementById('rtpLangSelect')) return;
    var wrap = document.createElement('div');
    wrap.className = 'rtp-lang-wrap';
    wrap.setAttribute('data-no-i18n', '');
    var sel = document.createElement('select');
    sel.id = 'rtpLangSelect';
    sel.className = 'rtp-lang-select';
    sel.setAttribute('data-no-i18n', '');
    sel.setAttribute('autocomplete', 'off');
    for (var i = 0; i < LANGS.length; i++) {
      var o = document.createElement('option');
      o.value = LANGS[i];
      o.textContent = NAMES[LANGS[i]];
      sel.appendChild(o);
    }
    sel.value = current;
    sel.addEventListener('change', function () { setLang(sel.value); });
    wrap.appendChild(sel);
    var header = document.querySelector('.topbar');
    if (header) {
      var icon = header.querySelector('.icon-btn');
      if (icon && icon.parentNode === header) header.insertBefore(wrap, icon);
      else header.appendChild(wrap);
    } else {
      wrap.className += ' rtp-lang-float';
      if (document.body) document.body.appendChild(wrap);
    }
  }

  function notify() {
    try {
      document.dispatchEvent(new CustomEvent('rtp-lang-change', { detail: { lang: current } }));
    } catch (e) { /* very old browsers */ }
  }

  function setLang(code) {
    if (LANGS.indexOf(code) < 0) code = 'en';
    var changed = code !== current;
    current = code;
    saveLang(code);
    clearQueue();
    updateChrome();
    applyAll();
    if (changed) notify();
  }

  function t(key, vars) {
    var out = String(key == null ? '' : key);
    if (current !== 'en') {
      var idx = LANG_INDEX[current];
      if (has(TABLE, out)) out = TABLE[out][idx];
      else {
        for (var j = 0; j < PATTERNS.length; j++) {
          var m = PATTERNS[j].re.exec(out);
          if (m) {
            out = PATTERNS[j].v[idx].replace(/\$(\d+)/g, function (all, n) {
              return m[Number(n)] != null ? m[Number(n)] : all;
            });
            break;
          }
        }
      }
    }
    if (vars && typeof vars === 'object') {
      out = out.replace(/\{(\w+)\}/g, function (all, k) { return has(vars, k) ? vars[k] : all; });
    }
    return out;
  }

  /* ---------- start ---------- */
  function init() {
    current = readLang();
    mountPicker();
    updateChrome();
    startObserver();
    if (current !== 'en') applyAll();
  }

  window.RTPI18N = {
    __ready: true,
    lang: function () { return current; },
    setLang: setLang,
    t: t,
    languages: LANGS.slice()
  };

  if (typeof document.addEventListener === 'function') {
    document.addEventListener('rtp-lang-change', function () {
      var sel = document.getElementById('rtpLangSelect');
      if (sel && sel.value !== current) sel.value = current;
    });
  }
  if (typeof window.addEventListener === 'function') {
    window.addEventListener('storage', function (e) {
      if (e && e.key === STORE_KEY && e.newValue && e.newValue !== current && LANGS.indexOf(e.newValue) >= 0) {
        setLang(e.newValue);
      }
    });
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
