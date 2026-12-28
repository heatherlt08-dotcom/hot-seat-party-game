#!/usr/bin/env node
/*
 * HOT SEAT — party game (single file, zero dependencies). Render-ready v3.
 *
 * On Render (free Node.js Web Service):  npm start   ->  node server.js
 *   Render sets PORT and RENDER_EXTERNAL_URL automatically. The server binds
 *   0.0.0.0 on PORT, and QR codes / join links use the public https URL.
 *
 * Locally on a MacBook:   node server.js
 * Then open the Wi-Fi link it prints on the laptop, tap "Open Big Screen",
 * and have everyone on the same Wi-Fi scan the QR code with their phones.
 *
 * Options (environment variables):
 *   PORT=3000              port to listen on (locally, falls back to the next free port if busy;
 *                          on Render it always uses the PORT Render provides)
 *   RENDER_EXTERNAL_URL    public URL used in QR codes / join links (set by Render)
 *   PUBLIC_URL=...         optional override for the public URL in QR codes / join links
 *   NO_OPEN=1              don't auto-open the browser on startup (local Mac only)
 *   HOST_IP=...            force the Wi-Fi IP address shown in QR codes / links (local only)
 */
"use strict";

const http = require("http");
const os = require("os");
const crypto = require("crypto");
const { spawn } = require("child_process");
const { URL } = require("url");
const { AsyncLocalStorage } = require("async_hooks");

const TRIVIA = [{"id":"e01","tier":"easy","prompt":"Which planet is the hottest in our solar system?","choices":["Mars","Jupiter","Mercury","Venus"],"correctIndex":3},{"id":"e02","tier":"easy","prompt":"How many hearts does an octopus have?","choices":["4","1","2","3"],"correctIndex":3},{"id":"e03","tier":"easy","prompt":"What color is a polar bear's skin under its fur?","choices":["White","Pink","Black","Gray"],"correctIndex":2},{"id":"e04","tier":"easy","prompt":"Which of these is botanically a true berry?","choices":["Raspberry","Banana","Blackberry","Strawberry"],"correctIndex":1},{"id":"e05","tier":"easy","prompt":"What is the national animal of Scotland?","choices":["Red deer stag","Golden eagle","Red lion","Unicorn"],"correctIndex":3},{"id":"e06","tier":"easy","prompt":"How many time zones does China officially use?","choices":["9","1","3","5"],"correctIndex":1},{"id":"e07","tier":"easy","prompt":"Which country has the most time zones when overseas territories are included?","choices":["Russia","United States","France","United Kingdom"],"correctIndex":2},{"id":"e08","tier":"easy","prompt":"What is the capital of Australia?","choices":["Melbourne","Canberra","Perth","Sydney"],"correctIndex":1},{"id":"e09","tier":"easy","prompt":"What is the capital of Canada?","choices":["Montreal","Ottawa","Toronto","Vancouver"],"correctIndex":1},{"id":"e10","tier":"easy","prompt":"What is the capital of Turkey?","choices":["Izmir","Bursa","Istanbul","Ankara"],"correctIndex":3},{"id":"e11","tier":"easy","prompt":"What is the capital of Brazil?","choices":["Salvador","Rio de Janeiro","São Paulo","Brasília"],"correctIndex":3},{"id":"e12","tier":"easy","prompt":"What is the capital of Switzerland?","choices":["Zurich","Geneva","Bern","Basel"],"correctIndex":2},{"id":"e13","tier":"easy","prompt":"What is the capital of New Zealand?","choices":["Christchurch","Wellington","Hamilton","Auckland"],"correctIndex":1},{"id":"e14","tier":"easy","prompt":"What is the capital of Morocco?","choices":["Rabat","Fez","Casablanca","Marrakesh"],"correctIndex":0},{"id":"e15","tier":"easy","prompt":"What is the capital of Nigeria?","choices":["Ibadan","Lagos","Abuja","Kano"],"correctIndex":2},{"id":"e16","tier":"easy","prompt":"What is the capital of Pakistan?","choices":["Karachi","Lahore","Islamabad","Peshawar"],"correctIndex":2},{"id":"e17","tier":"easy","prompt":"What is the capital of Vietnam?","choices":["Hanoi","Da Nang","Hue","Ho Chi Minh City"],"correctIndex":0},{"id":"e18","tier":"easy","prompt":"Which U.S. state is the smallest by area?","choices":["Connecticut","Hawaii","Rhode Island","Delaware"],"correctIndex":2},{"id":"e19","tier":"easy","prompt":"What is the chemical symbol for potassium?","choices":["Pt","P","Po","K"],"correctIndex":3},{"id":"e20","tier":"easy","prompt":"What is the chemical symbol for sodium?","choices":["S","So","Na","Sd"],"correctIndex":2},{"id":"e21","tier":"easy","prompt":"What is the smallest bone in the human body?","choices":["Incus","Malleus","Stapes","Hyoid"],"correctIndex":2},{"id":"e22","tier":"easy","prompt":"What is the longest bone in the human body?","choices":["Femur","Humerus","Fibula","Tibia"],"correctIndex":0},{"id":"e23","tier":"easy","prompt":"Which blood type is the universal donor for red blood cells?","choices":["A positive","B negative","AB positive","O negative"],"correctIndex":3},{"id":"e24","tier":"easy","prompt":"Which ABO blood type is the universal recipient for red blood cells?","choices":["Type AB","Type O","Type A","Type B"],"correctIndex":0},{"id":"e25","tier":"easy","prompt":"What shape are wombat droppings?","choices":["Round","Cube-shaped","Spiral","Star-shaped"],"correctIndex":1},{"id":"e26","tier":"easy","prompt":"Where is a shrimp's heart located?","choices":["In its head","In its belly","In its claws","In its tail"],"correctIndex":0},{"id":"e27","tier":"easy","prompt":"A group of flamingos is called a what?","choices":["A colony","A blush","A flock","A flamboyance"],"correctIndex":3},{"id":"e28","tier":"easy","prompt":"What is a group of crows called?","choices":["A colony","A parliament","A murder","A congress"],"correctIndex":2},{"id":"e29","tier":"easy","prompt":"What is the only mammal capable of true, sustained flight?","choices":["Flying squirrel","Bat","Sugar glider","Colugo"],"correctIndex":1},{"id":"e30","tier":"easy","prompt":"Which of these mammals lays eggs?","choices":["Kangaroo","Platypus","Koala","Wombat"],"correctIndex":1},{"id":"e31","tier":"easy","prompt":"What is the largest desert on Earth?","choices":["Arabian","Gobi","Antarctica","Sahara"],"correctIndex":2},{"id":"e32","tier":"easy","prompt":"What is the largest hot desert on Earth?","choices":["Gobi","Kalahari","Sahara","Arabian"],"correctIndex":2},{"id":"e33","tier":"easy","prompt":"What is the capital of Tanzania, where the government is based?","choices":["Zanzibar City","Dar es Salaam","Dodoma","Arusha"],"correctIndex":2},{"id":"e34","tier":"easy","prompt":"What is the capital of Côte d'Ivoire?","choices":["Abidjan","Yamoussoukro","Bouaké","San-Pédro"],"correctIndex":1},{"id":"e35","tier":"easy","prompt":"Which planet rotates on its side, with an axial tilt of about 98 degrees?","choices":["Saturn","Uranus","Venus","Neptune"],"correctIndex":1},{"id":"e36","tier":"easy","prompt":"Which planet has a day (one rotation) longer than its year (one orbit)?","choices":["Mars","Neptune","Venus","Mercury"],"correctIndex":2},{"id":"e37","tier":"easy","prompt":"Which letter does not appear in the name of any U.S. state?","choices":["J","Q","X","Z"],"correctIndex":1},{"id":"e38","tier":"easy","prompt":"How many neck vertebrae does a giraffe have?","choices":["7","12","18","24"],"correctIndex":0},{"id":"e39","tier":"easy","prompt":"Which bird is famous for being able to fly backwards?","choices":["Hummingbird","Kingfisher","Swallow","Swift"],"correctIndex":0},{"id":"e40","tier":"easy","prompt":"What is a group of owls called?","choices":["A wisdom","A stare","A hoot","A parliament"],"correctIndex":3},{"id":"e41","tier":"easy","prompt":"Which sea creature has blue blood because it uses copper, not iron, to carry oxygen?","choices":["Sea turtle","Manatee","Dolphin","Horseshoe crab"],"correctIndex":3},{"id":"e42","tier":"easy","prompt":"Which is the only metal that is liquid at standard room temperature (about 20 °C)?","choices":["Caesium","Mercury","Gallium","Bromine"],"correctIndex":1},{"id":"e43","tier":"easy","prompt":"What is the largest island in the world? (Australia is counted as a continent.)","choices":["Greenland","New Guinea","Borneo","Madagascar"],"correctIndex":0},{"id":"e44","tier":"easy","prompt":"Who was the first U.S. president to live in the White House?","choices":["John Adams","Thomas Jefferson","James Madison","George Washington"],"correctIndex":0},{"id":"e45","tier":"easy","prompt":"What is the constitutional capital of the Netherlands?","choices":["Rotterdam","Utrecht","Amsterdam","The Hague"],"correctIndex":2},{"id":"e46","tier":"easy","prompt":"What is the largest organ of the human body?","choices":["Small intestine","Liver","Skin","Lungs"],"correctIndex":2},{"id":"e47","tier":"easy","prompt":"What is the most abundant gas in Earth's atmosphere?","choices":["Oxygen","Carbon dioxide","Nitrogen","Argon"],"correctIndex":2},{"id":"e48","tier":"easy","prompt":"What is the capital of Kazakhstan? (It was briefly called Nur-Sultan from 2019 to 2022.)","choices":["Astana","Shymkent","Karaganda","Almaty"],"correctIndex":0},{"id":"m01","tier":"medium","prompt":"What is the capital of Bhutan?","choices":["Paro","Gangtok","Kathmandu","Thimphu"],"correctIndex":3},{"id":"m02","tier":"medium","prompt":"What is the capital of Myanmar?","choices":["Bago","Yangon","Naypyidaw","Mandalay"],"correctIndex":2},{"id":"m03","tier":"medium","prompt":"What is the capital of Mongolia?","choices":["Ulaanbaatar","Astana","Bishkek","Tashkent"],"correctIndex":0},{"id":"m04","tier":"medium","prompt":"What is the capital of Liechtenstein?","choices":["Schaan","Balzers","Triesen","Vaduz"],"correctIndex":3},{"id":"m05","tier":"medium","prompt":"What is the official capital of Sri Lanka, where its parliament sits?","choices":["Kandy","Galle","Colombo","Sri Jayawardenepura Kotte"],"correctIndex":3},{"id":"m06","tier":"medium","prompt":"What is the capital of Burkina Faso?","choices":["Accra","Ouagadougou","Bamako","Niamey"],"correctIndex":1},{"id":"m07","tier":"medium","prompt":"What is the capital of Slovenia?","choices":["Ljubljana","Zagreb","Bratislava","Sarajevo"],"correctIndex":0},{"id":"m08","tier":"medium","prompt":"What is the capital of Slovakia?","choices":["Ljubljana","Prague","Budapest","Bratislava"],"correctIndex":3},{"id":"m09","tier":"medium","prompt":"What is the capital of Estonia?","choices":["Vilnius","Helsinki","Tallinn","Riga"],"correctIndex":2},{"id":"m10","tier":"medium","prompt":"What is the capital of Latvia?","choices":["Vilnius","Kaunas","Riga","Tallinn"],"correctIndex":2},{"id":"m11","tier":"medium","prompt":"What is the capital of Lithuania?","choices":["Kaunas","Vilnius","Riga","Tallinn"],"correctIndex":1},{"id":"m12","tier":"medium","prompt":"What is the capital of Georgia (the country)?","choices":["Tbilisi","Yerevan","Baku","Batumi"],"correctIndex":0},{"id":"m13","tier":"medium","prompt":"What is the capital of Armenia?","choices":["Tbilisi","Baku","Gyumri","Yerevan"],"correctIndex":3},{"id":"m14","tier":"medium","prompt":"What is the capital of Azerbaijan?","choices":["Yerevan","Ganja","Baku","Tbilisi"],"correctIndex":2},{"id":"m15","tier":"medium","prompt":"What is the capital of Cyprus?","choices":["Paphos","Nicosia","Limassol","Larnaca"],"correctIndex":1},{"id":"m16","tier":"medium","prompt":"What is the capital of Malta?","choices":["Valletta","Mdina","Sliema","Victoria"],"correctIndex":0},{"id":"m17","tier":"medium","prompt":"What is the deepest lake in the world?","choices":["Lake Baikal","Lake Tanganyika","Lake Superior","Caspian Sea"],"correctIndex":0},{"id":"m18","tier":"medium","prompt":"What is the largest moon in the solar system?","choices":["Callisto","Io","Titan","Ganymede"],"correctIndex":3},{"id":"m19","tier":"medium","prompt":"How many symphonies did Beethoven complete?","choices":["10","7","8","9"],"correctIndex":3},{"id":"m20","tier":"medium","prompt":"In what year was the Treaty of Versailles signed?","choices":["1921","1917","1918","1919"],"correctIndex":3},{"id":"m21","tier":"medium","prompt":"In what year did the Chernobyl nuclear disaster occur?","choices":["1984","1985","1986","1988"],"correctIndex":2},{"id":"m22","tier":"medium","prompt":"Who was the first woman to win a Nobel Prize?","choices":["Marie Curie","Ada Lovelace","Lise Meitner","Rosalind Franklin"],"correctIndex":0},{"id":"m23","tier":"medium","prompt":"Who composed the violin concertos known as \"The Four Seasons\"?","choices":["George Frideric Handel","Wolfgang Amadeus Mozart","Johann Sebastian Bach","Antonio Vivaldi"],"correctIndex":3},{"id":"m24","tier":"medium","prompt":"Who wrote the dystopian novel \"1984\"?","choices":["H. G. Wells","Aldous Huxley","George Orwell","Ray Bradbury"],"correctIndex":2},{"id":"m25","tier":"medium","prompt":"Who painted \"The Persistence of Memory,\" the famous melting-clocks painting?","choices":["Salvador Dalí","René Magritte","Joan Miró","Pablo Picasso"],"correctIndex":0},{"id":"m26","tier":"medium","prompt":"Who wrote the novel \"One Hundred Years of Solitude\"?","choices":["Gabriel García Márquez","Mario Vargas Llosa","Isabel Allende","Jorge Luis Borges"],"correctIndex":0},{"id":"m27","tier":"medium","prompt":"Which element has the chemical symbol W?","choices":["Silver","Zinc","Tin","Tungsten"],"correctIndex":3},{"id":"m28","tier":"medium","prompt":"How many pairs of aortic arches, often called \"hearts,\" does an earthworm have?","choices":["8","2","3","5"],"correctIndex":3},{"id":"m29","tier":"medium","prompt":"What is the rarest of the eight main blood types?","choices":["O negative","B negative","A negative","AB negative"],"correctIndex":3},{"id":"m30","tier":"medium","prompt":"How many time zones does Russia span?","choices":["9","10","11","12"],"correctIndex":2},{"id":"m31","tier":"medium","prompt":"What is the deepest known ocean trench?","choices":["Puerto Rico Trench","Philippine Trench","Mariana Trench","Tonga Trench"],"correctIndex":2},{"id":"m32","tier":"medium","prompt":"Which language has the most native speakers?","choices":["Spanish","Mandarin Chinese","English","Hindi"],"correctIndex":1},{"id":"m33","tier":"medium","prompt":"In what year was Magna Carta sealed?","choices":["1492","1066","1215","1415"],"correctIndex":2},{"id":"m34","tier":"medium","prompt":"In what year did Apollo 11 land humans on the Moon?","choices":["1967","1968","1969","1970"],"correctIndex":2},{"id":"m35","tier":"medium","prompt":"Who was the first human in space?","choices":["John Glenn","Alan Shepard","Gherman Titov","Yuri Gagarin"],"correctIndex":3},{"id":"m36","tier":"medium","prompt":"In what year did the Wright brothers make their first powered flight?","choices":["1903","1905","1899","1901"],"correctIndex":0},{"id":"m37","tier":"medium","prompt":"How many players does one rugby union team have on the field?","choices":["17","11","13","15"],"correctIndex":3},{"id":"m38","tier":"medium","prompt":"Which country gave the Statue of Liberty to the United States?","choices":["England","France","Spain","Italy"],"correctIndex":1},{"id":"m39","tier":"medium","prompt":"Which element is the most abundant in Earth's crust by weight?","choices":["Oxygen","Aluminium","Iron","Silicon"],"correctIndex":0},{"id":"m40","tier":"medium","prompt":"What is the currency of Switzerland?","choices":["Swiss franc","Krone","Swiss mark","Euro"],"correctIndex":0},{"id":"m41","tier":"medium","prompt":"What is the currency of South Africa?","choices":["Kwacha","Shilling","Rand","Pula"],"correctIndex":2},{"id":"m42","tier":"medium","prompt":"What is the currency of Thailand?","choices":["Kyat","Baht","Kip","Dong"],"correctIndex":1},{"id":"m43","tier":"medium","prompt":"What is the currency of Poland?","choices":["Zloty","Koruna","Forint","Leu"],"correctIndex":0},{"id":"m44","tier":"medium","prompt":"What is the capital of Iceland?","choices":["Akureyri","Kópavogur","Hafnarfjörður","Reykjavík"],"correctIndex":3},{"id":"m45","tier":"medium","prompt":"What is the capital of Belarus?","choices":["Brest","Vitebsk","Minsk","Gomel"],"correctIndex":2},{"id":"m46","tier":"medium","prompt":"What is the capital of Moldova?","choices":["Bender","Chișinău","Tiraspol","Bălți"],"correctIndex":1},{"id":"m47","tier":"medium","prompt":"What is the capital of Albania?","choices":["Tirana","Durrës","Vlorë","Shkodër"],"correctIndex":0},{"id":"m48","tier":"medium","prompt":"What is the capital of Croatia?","choices":["Split","Dubrovnik","Rijeka","Zagreb"],"correctIndex":3},{"id":"h01","tier":"hard","prompt":"What is the capital of Palau?","choices":["Koror","Melekeok","Airai","Ngerulmud"],"correctIndex":3},{"id":"h02","tier":"hard","prompt":"What is Bolivia's constitutional capital?","choices":["Santa Cruz","Cochabamba","La Paz","Sucre"],"correctIndex":3},{"id":"h03","tier":"hard","prompt":"Where is Bolivia's seat of government, including the president and congress?","choices":["Oruro","Sucre","La Paz","Santa Cruz"],"correctIndex":2},{"id":"h04","tier":"hard","prompt":"What is South Africa's executive capital?","choices":["Cape Town","Pretoria","Bloemfontein","Johannesburg"],"correctIndex":1},{"id":"h05","tier":"hard","prompt":"What is South Africa's legislative capital?","choices":["Cape Town","Bloemfontein","Durban","Pretoria"],"correctIndex":0},{"id":"h06","tier":"hard","prompt":"What is South Africa's judicial capital?","choices":["Bloemfontein","Johannesburg","Pretoria","Cape Town"],"correctIndex":0},{"id":"h07","tier":"hard","prompt":"What is the capital of Eritrea?","choices":["Assab","Asmara","Massawa","Keren"],"correctIndex":1},{"id":"h08","tier":"hard","prompt":"What is the capital of Belize?","choices":["Belmopan","Belize City","San Ignacio","Orange Walk"],"correctIndex":0},{"id":"h09","tier":"hard","prompt":"In what year was the Battle of Hastings fought?","choices":["1215","1415","1485","1066"],"correctIndex":3},{"id":"h10","tier":"hard","prompt":"In what year did Constantinople fall to the Ottoman Empire?","choices":["1453","1492","1521","1204"],"correctIndex":0},{"id":"h11","tier":"hard","prompt":"In what year did Christopher Columbus first reach the Americas?","choices":["1498","1502","1488","1492"],"correctIndex":3},{"id":"h12","tier":"hard","prompt":"In what year did World War I begin?","choices":["1918","1912","1914","1916"],"correctIndex":2},{"id":"h13","tier":"hard","prompt":"In what year did World War II begin in Europe?","choices":["1937","1938","1939","1941"],"correctIndex":2},{"id":"h14","tier":"hard","prompt":"In what year did the Russian Revolution overthrow the tsarist government?","choices":["1914","1917","1922","1905"],"correctIndex":1},{"id":"h15","tier":"hard","prompt":"In what year was the Cuban Missile Crisis?","choices":["1962","1964","1959","1961"],"correctIndex":0},{"id":"h16","tier":"hard","prompt":"In what year was the Berlin Wall built?","choices":["1968","1949","1953","1961"],"correctIndex":3},{"id":"h17","tier":"hard","prompt":"In what year were the first modern Olympic Games held?","choices":["1896","1900","1904","1912"],"correctIndex":0},{"id":"h18","tier":"hard","prompt":"Which Apollo mission first landed humans on the Moon?","choices":["Apollo 10","Apollo 11","Apollo 13","Apollo 8"],"correctIndex":1},{"id":"h19","tier":"hard","prompt":"Who composed the ballet score \"The Rite of Spring\"?","choices":["Maurice Ravel","Béla Bartók","Claude Debussy","Igor Stravinsky"],"correctIndex":3},{"id":"h20","tier":"hard","prompt":"Who composed the opera \"The Magic Flute\"?","choices":["Ludwig van Beethoven","Christoph Willibald Gluck","Joseph Haydn","Wolfgang Amadeus Mozart"],"correctIndex":3},{"id":"h21","tier":"hard","prompt":"Who painted \"Guernica\"?","choices":["Francisco Goya","Salvador Dalí","Pablo Picasso","Joan Miró"],"correctIndex":2},{"id":"h22","tier":"hard","prompt":"Who painted \"The Night Watch\"?","choices":["Johannes Vermeer","Rembrandt","Frans Hals","Peter Paul Rubens"],"correctIndex":1},{"id":"h23","tier":"hard","prompt":"Who painted \"The Birth of Venus\"?","choices":["Raphael","Titian","Michelangelo","Sandro Botticelli"],"correctIndex":3},{"id":"h24","tier":"hard","prompt":"Who painted \"The Scream\"?","choices":["James Ensor","Egon Schiele","Edvard Munch","Gustav Klimt"],"correctIndex":2},{"id":"h25","tier":"hard","prompt":"Who painted \"American Gothic\"?","choices":["Andrew Wyeth","Grant Wood","Edward Hopper","Thomas Hart Benton"],"correctIndex":1},{"id":"h26","tier":"hard","prompt":"Who wrote the novel \"Beloved\"?","choices":["Toni Morrison","Alice Walker","Maya Angelou","Zora Neale Hurston"],"correctIndex":0},{"id":"h27","tier":"hard","prompt":"Who wrote the novel \"The Stranger\" (\"L'Étranger\")?","choices":["Albert Camus","Simone de Beauvoir","Jean Genet","Jean-Paul Sartre"],"correctIndex":0},{"id":"h28","tier":"hard","prompt":"Who wrote \"Crime and Punishment\"?","choices":["Ivan Turgenev","Anton Chekhov","Leo Tolstoy","Fyodor Dostoevsky"],"correctIndex":3},{"id":"h29","tier":"hard","prompt":"Who wrote \"Madame Bovary\"?","choices":["Guy de Maupassant","Gustave Flaubert","Émile Zola","Honoré de Balzac"],"correctIndex":1},{"id":"h30","tier":"hard","prompt":"Who wrote the novel \"Ulysses\"?","choices":["Oscar Wilde","James Joyce","W. B. Yeats","Samuel Beckett"],"correctIndex":1},{"id":"h31","tier":"hard","prompt":"Who wrote the novel \"Things Fall Apart\"?","choices":["Chinua Achebe","Wole Soyinka","Ngũgĩ wa Thiong'o","Nadine Gordimer"],"correctIndex":0},{"id":"h32","tier":"hard","prompt":"Who wrote the novel \"Midnight's Children\"?","choices":["Arundhati Roy","Amitav Ghosh","Vikram Seth","Salman Rushdie"],"correctIndex":3},{"id":"h33","tier":"hard","prompt":"Who wrote the 1952 novel \"Invisible Man\"?","choices":["James Baldwin","Langston Hughes","Ralph Ellison","Richard Wright"],"correctIndex":2},{"id":"h34","tier":"hard","prompt":"What is the SI unit of magnetic flux?","choices":["Gauss","Tesla","Weber","Henry"],"correctIndex":2},{"id":"h35","tier":"hard","prompt":"What is the SI unit of inductance?","choices":["Farad","Henry","Weber","Siemens"],"correctIndex":1},{"id":"h36","tier":"hard","prompt":"What is the SI unit of capacitance?","choices":["Henry","Ohm","Coulomb","Farad"],"correctIndex":3},{"id":"h37","tier":"hard","prompt":"What is the SI unit of electrical conductance?","choices":["Tesla","Weber","Siemens","Ohm"],"correctIndex":2},{"id":"h38","tier":"hard","prompt":"What is the exact speed of light in a vacuum?","choices":["3,000,000 m/s","299,792,458 m/s","300,000,000 m/s","186,000 m/s"],"correctIndex":1},{"id":"h39","tier":"hard","prompt":"Which mountain is tallest when measured from base to peak?","choices":["Mount Everest","Mauna Kea","Chimborazo","Denali"],"correctIndex":1},{"id":"h40","tier":"hard","prompt":"What is the longest mountain range on land?","choices":["Andes","Rocky Mountains","Himalayas","Ural Mountains"],"correctIndex":0},{"id":"h41","tier":"hard","prompt":"What is the largest lake in the world by surface area?","choices":["Lake Superior","Lake Victoria","Lake Baikal","Caspian Sea"],"correctIndex":3},{"id":"h42","tier":"hard","prompt":"What is the most abundant element in the universe?","choices":["Oxygen","Carbon","Hydrogen","Helium"],"correctIndex":2},{"id":"h43","tier":"hard","prompt":"In what year was the first Super Bowl played?","choices":["1970","1966","1967","1968"],"correctIndex":2},{"id":"h44","tier":"hard","prompt":"In what year was the Treaty of Rome signed, creating the European Economic Community?","choices":["1951","1957","1967","1992"],"correctIndex":1},{"id":"h45","tier":"hard","prompt":"In what year was the United Nations founded?","choices":["1945","1946","1948","1944"],"correctIndex":0},{"id":"h46","tier":"hard","prompt":"In what year was NATO founded?","choices":["1949","1955","1945","1947"],"correctIndex":0},{"id":"h47","tier":"hard","prompt":"What is the administrative capital of Eswatini?","choices":["Siteki","Mbabane","Lobamba","Manzini"],"correctIndex":1},{"id":"h48","tier":"hard","prompt":"What is the capital of North Macedonia?","choices":["Skopje","Ohrid","Bitola","Tetovo"],"correctIndex":0},{"id":"w01","tier":"wildcard","prompt":"Which country has more ancient pyramids than Egypt?","choices":["Sudan","Mexico","Peru","China"],"correctIndex":0},{"id":"w02","tier":"wildcard","prompt":"How many time zones does France span when overseas territories are included?","choices":["11","12","13","10"],"correctIndex":1},{"id":"w03","tier":"wildcard","prompt":"Which country has no official capital city?","choices":["Palau","Kiribati","Nauru","Tuvalu"],"correctIndex":2},{"id":"w04","tier":"wildcard","prompt":"Which U.S. president was a partner in a store that held a liquor license?","choices":["Ulysses S. Grant","Abraham Lincoln","George Washington","Thomas Jefferson"],"correctIndex":1},{"id":"w05","tier":"wildcard","prompt":"Which U.S. president was never elected president or vice president?","choices":["Gerald Ford","Harry Truman","Lyndon B. Johnson","Chester A. Arthur"],"correctIndex":0},{"id":"w06","tier":"wildcard","prompt":"Which food can remain edible for decades, or longer, if it is sealed?","choices":["Milk","Bread","Fresh meat","Honey"],"correctIndex":3},{"id":"w07","tier":"wildcard","prompt":"What shape are a goat's pupils?","choices":["Perfect circles","Crescent moons","Horizontal rectangles","Vertical slits"],"correctIndex":2},{"id":"w08","tier":"wildcard","prompt":"How many dots are on a standard pair of dice, counting all sides?","choices":["48","21","36","42"],"correctIndex":3},{"id":"w09","tier":"wildcard","prompt":"The shortest war in recorded history, between Britain and Zanzibar in 1896, lasted about how long?","choices":["38 minutes","3 hours","1 day","3 days"],"correctIndex":0},{"id":"w10","tier":"wildcard","prompt":"Cleopatra lived closer in time to which of these?","choices":["The building of the Great Pyramid of Giza","The Moon landing","The founding of Rome","The reign of Tutankhamun"],"correctIndex":1},{"id":"w11","tier":"wildcard","prompt":"Which of these is older?","choices":["Oxford University","The printing press","The Inca Empire","The Aztec Empire"],"correctIndex":0},{"id":"w12","tier":"wildcard","prompt":"What unusual request did Fredric Baur, who designed the Pringles can, have carried out after his death?","choices":["He was buried with a deck of cards","He was buried at sea in a barrel","He was buried in a Pringles can","He was buried standing up"],"correctIndex":2},{"id":"w13","tier":"wildcard","prompt":"What is the tallest mountain in the solar system, found on Mars?","choices":["Elysium Mons","Olympus Mons","Mauna Kea","Mount Everest"],"correctIndex":1},{"id":"w14","tier":"wildcard","prompt":"Which mammal holds the record for the longest dive, at nearly four hours?","choices":["Cuvier's beaked whale","Sperm whale","Bottlenose dolphin","Sea otter"],"correctIndex":0},{"id":"w15","tier":"wildcard","prompt":"Which planet spins in the opposite direction to most of the others, so the Sun rises in the west?","choices":["Mars","Jupiter","Neptune","Venus"],"correctIndex":3},{"id":"w16","tier":"wildcard","prompt":"What is the name for the earthy smell of rain on dry ground?","choices":["Ozone","Humus","Petrichor","Geosmin"],"correctIndex":2},{"id":"w17","tier":"wildcard","prompt":"What is the study of flags called?","choices":["Philately","Vexillology","Cartography","Heraldry"],"correctIndex":1},{"id":"w18","tier":"wildcard","prompt":"What is the fear of the number 13 called?","choices":["Triskaidekaphobia","Tetraphobia","Arachnophobia","Claustrophobia"],"correctIndex":0},{"id":"w19","tier":"wildcard","prompt":"What is a group of pandas called?","choices":["A pack","A herd","A troop","An embarrassment"],"correctIndex":3},{"id":"w20","tier":"wildcard","prompt":"What is a group of ferrets called?","choices":["A pack","A colony","A nest","A business"],"correctIndex":3},{"id":"w21","tier":"wildcard","prompt":"What is a group of jellyfish called?","choices":["A pod","A herd","A smack","A school"],"correctIndex":2},{"id":"w22","tier":"wildcard","prompt":"What is a group of rhinoceroses called?","choices":["A troop","A crash","A herd","A pack"],"correctIndex":1},{"id":"w23","tier":"wildcard","prompt":"Which animal's fingerprints are so similar to humans' that they have reportedly been confused at crime scenes?","choices":["Chimpanzee","Koala","Gorilla","Orangutan"],"correctIndex":1},{"id":"w24","tier":"wildcard","prompt":"How many months of the year have at least 28 days?","choices":["2","6","12","1"],"correctIndex":2},{"id":"w25","tier":"wildcard","prompt":"What is the currency of Hungary?","choices":["Zloty","Leu","Forint","Koruna"],"correctIndex":2},{"id":"w26","tier":"wildcard","prompt":"What is the currency of Vietnam?","choices":["Kyat","Dong","Kip","Baht"],"correctIndex":1},{"id":"w27","tier":"wildcard","prompt":"What is the currency of Malaysia?","choices":["Ringgit","Rupiah","Baht","Peso"],"correctIndex":0},{"id":"w28","tier":"wildcard","prompt":"What is the currency of Ethiopia?","choices":["Shilling","Naira","Cedi","Birr"],"correctIndex":3},{"id":"w29","tier":"wildcard","prompt":"What is the currency of Ukraine?","choices":["Leu","Koruna","Hryvnia","Ruble"],"correctIndex":2},{"id":"w30","tier":"wildcard","prompt":"What is the currency of the Czech Republic?","choices":["Zloty","Lev","Koruna","Forint"],"correctIndex":2},{"id":"w31","tier":"wildcard","prompt":"What is the currency of Israel?","choices":["Pound","Shekel","Dinar","Rial"],"correctIndex":1},{"id":"w32","tier":"wildcard","prompt":"What is the currency of Ghana?","choices":["Cedi","Naira","Dalasi","Leone"],"correctIndex":0},{"id":"w33","tier":"wildcard","prompt":"What is the currency of Nigeria?","choices":["Cedi","Franc","Shilling","Naira"],"correctIndex":3},{"id":"w34","tier":"wildcard","prompt":"What is the currency of Bangladesh?","choices":["Kyat","Rufiyaa","Taka","Rupee"],"correctIndex":2},{"id":"w35","tier":"wildcard","prompt":"What is the capital of Vanuatu?","choices":["Norsup","Port Vila","Luganville","Isangel"],"correctIndex":1},{"id":"w36","tier":"wildcard","prompt":"What is the capital of Kiribati?","choices":["South Tarawa","Kiritimati","Betio","Tabuaeran"],"correctIndex":0},{"id":"w37","tier":"wildcard","prompt":"What is the capital of Tuvalu?","choices":["Vaiaku","Asau","Lolua","Funafuti"],"correctIndex":3},{"id":"w38","tier":"wildcard","prompt":"What is the capital of Tonga?","choices":["Pangai","Ohonua","Nukuʻalofa","Neiafu"],"correctIndex":2},{"id":"w39","tier":"wildcard","prompt":"What is the capital of Samoa?","choices":["Mulifanua","Apia","Salelologa","Asau"],"correctIndex":1},{"id":"w40","tier":"wildcard","prompt":"What is the capital of Fiji?","choices":["Labasa","Suva","Nadi","Lautoka"],"correctIndex":1},{"id":"w41","tier":"wildcard","prompt":"What is the capital of Papua New Guinea?","choices":["Port Moresby","Lae","Madang","Mount Hagen"],"correctIndex":0},{"id":"w42","tier":"wildcard","prompt":"What is the capital of the Solomon Islands?","choices":["Gizo","Auki","Noro","Honiara"],"correctIndex":3},{"id":"w43","tier":"wildcard","prompt":"Which chess piece always lands on a square of the opposite color from the one it started on?","choices":["Rook","Queen","Knight","Bishop"],"correctIndex":2},{"id":"w44","tier":"wildcard","prompt":"What is the fear of long words called?","choices":["Agoraphobia","Hippopotomonstrosesquippedaliophobia","Arachnophobia","Claustrophobia"],"correctIndex":1},{"id":"w45","tier":"wildcard","prompt":"What is a male goose called?","choices":["A gander","A cob","A drake","A stallion"],"correctIndex":0},{"id":"w46","tier":"wildcard","prompt":"What is a female fox called?","choices":["A doe","A jenny","A sow","A vixen"],"correctIndex":3},{"id":"w47","tier":"wildcard","prompt":"Which country has a land border with Brazil through French Guiana?","choices":["Portugal","Netherlands","France","Spain"],"correctIndex":2},{"id":"w48","tier":"wildcard","prompt":"What is the only sea with no coastline?","choices":["Aral Sea","Sargasso Sea","Dead Sea","Caspian Sea"],"correctIndex":1}];

// ---------- QR Code generator (byte mode, ECC level M, versions 1-10) ----------
const QR = (() => {
  // [ec codewords per block, [[blockCount, dataCodewordsPerBlock], ...]] for level M
  const EC_M = {
    1: [10, [[1, 16]]],
    2: [16, [[1, 28]]],
    3: [26, [[1, 44]]],
    4: [18, [[2, 32]]],
    5: [24, [[2, 43]]],
    6: [16, [[4, 27]]],
    7: [18, [[4, 31]]],
    8: [22, [[2, 38], [2, 39]]],
    9: [22, [[3, 36], [2, 37]]],
    10: [26, [[4, 43], [1, 44]]],
  };
  const ALIGN = {
    1: [], 2: [6, 18], 3: [6, 22], 4: [6, 26], 5: [6, 30],
    6: [6, 34], 7: [6, 22, 38], 8: [6, 24, 42], 9: [6, 26, 46], 10: [6, 28, 50],
  };

  // Galois field GF(256), primitive polynomial 0x11D
  const EXP = new Uint8Array(512);
  const LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      EXP[i] = x;
      LOG[x] = i;
      x <<= 1;
      if (x & 0x100) x ^= 0x11d;
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255];
  })();
  const mul = (a, b) => (a === 0 || b === 0 ? 0 : EXP[LOG[a] + LOG[b]]);

  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= mul(poly[j], EXP[i]);
      }
      poly = next;
    }
    return poly;
  }

  function rsRemainder(data, degree) {
    const gen = rsGenerator(degree);
    const res = new Array(degree).fill(0);
    for (const b of data) {
      const factor = b ^ res.shift();
      res.push(0);
      for (let i = 0; i < degree; i++) res[i] ^= mul(gen[i + 1], factor);
    }
    return res;
  }

  function dataCapacity(version) {
    const [, groups] = EC_M[version];
    return groups.reduce((s, [n, d]) => s + n * d, 0);
  }

  function encodeData(bytes, version) {
    const bits = [];
    const push = (val, len) => { for (let i = len - 1; i >= 0; i--) bits.push((val >>> i) & 1); };
    push(0b0100, 4); // byte mode
    push(bytes.length, version < 10 ? 8 : 16);
    for (const b of bytes) push(b, 8);
    const capacityBits = dataCapacity(version) * 8;
    push(0, Math.min(4, capacityBits - bits.length));
    while (bits.length % 8 !== 0) bits.push(0);
    const out = [];
    for (let i = 0; i < bits.length; i += 8) {
      let v = 0;
      for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
      out.push(v);
    }
    for (let pad = 0xec; out.length < dataCapacity(version); pad ^= 0xec ^ 0x11) out.push(pad);
    return out;
  }

  function addEccAndInterleave(data, version) {
    const [ecLen, groups] = EC_M[version];
    const blocks = [];
    let k = 0;
    for (const [count, dataLen] of groups) {
      for (let i = 0; i < count; i++) {
        const d = data.slice(k, k + dataLen);
        k += dataLen;
        blocks.push({ data: d, ecc: rsRemainder(d, ecLen) });
      }
    }
    const out = [];
    const maxData = Math.max(...blocks.map((b) => b.data.length));
    for (let i = 0; i < maxData; i++) for (const b of blocks) if (i < b.data.length) out.push(b.data[i]);
    for (let i = 0; i < ecLen; i++) for (const b of blocks) out.push(b.ecc[i]);
    return out;
  }

  function newMatrix(size) {
    return Array.from({ length: size }, () => new Array(size).fill(null));
  }

  function drawFunctionPatterns(m, version) {
    const size = m.length;
    const set = (r, c, v) => { if (r >= 0 && c >= 0 && r < size && c < size) m[r][c] = v ? 1 : 0; };
    // Finder patterns + separators
    const finder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) for (let dc = -1; dc <= 7; dc++) {
        const r = r0 + dr, c = c0 + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inFinder = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const dark = inFinder && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
        m[r][c] = dark ? 1 : 0;
      }
    };
    finder(0, 0); finder(0, size - 7); finder(size - 7, 0);
    // Timing patterns
    for (let i = 8; i < size - 8; i++) {
      m[6][i] = i % 2 === 0 ? 1 : 0;
      m[i][6] = i % 2 === 0 ? 1 : 0;
    }
    // Alignment patterns
    const pos = ALIGN[version];
    for (const r of pos) for (const c of pos) {
      if ((r === 6 && c === 6) || (r === 6 && c === size - 7) || (r === size - 7 && c === 6)) continue;
      for (let dr = -2; dr <= 2; dr++) for (let dc = -2; dc <= 2; dc++) {
        const ring = Math.max(Math.abs(dr), Math.abs(dc));
        m[r + dr][c + dc] = ring === 1 ? 0 : 1;
      }
    }
    // Reserve format info areas (filled later) and dark module
    for (let i = 0; i < 9; i++) {
      if (m[8][i] === null) m[8][i] = 0;
      if (m[i][8] === null) m[i][8] = 0;
    }
    for (let i = 0; i < 8; i++) {
      if (m[8][size - 1 - i] === null) m[8][size - 1 - i] = 0;
      if (m[size - 1 - i][8] === null) m[size - 1 - i][8] = 0;
    }
    m[size - 8][8] = 1; // dark module
    // Version info (versions 7+)
    if (version >= 7) {
      let rem = version;
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25);
      const bits = (version << 12) | rem;
      for (let i = 0; i < 18; i++) {
        const bit = (bits >>> i) & 1;
        const a = size - 11 + (i % 3);
        const b = Math.floor(i / 3);
        m[b][a] = bit;
        m[a][b] = bit;
      }
    }
    void set;
  }

  function isFunction(reserved, r, c) { return reserved[r][c]; }

  function placeData(m, reserved, codewords) {
    const size = m.length;
    const bits = [];
    for (const cw of codewords) for (let i = 7; i >= 0; i--) bits.push((cw >>> i) & 1);
    let idx = 0;
    let upward = true;
    for (let right = size - 1; right >= 1; right -= 2) {
      if (right === 6) right = 5;
      for (let vert = 0; vert < size; vert++) {
        const r = upward ? size - 1 - vert : vert;
        for (let j = 0; j < 2; j++) {
          const c = right - j;
          if (!reserved[r][c]) {
            m[r][c] = idx < bits.length ? bits[idx] : 0;
            idx++;
          }
        }
      }
      upward = !upward;
    }
  }

  const MASKS = [
    (r, c) => (r + c) % 2 === 0,
    (r, c) => r % 2 === 0,
    (r, c) => c % 3 === 0,
    (r, c) => (r + c) % 3 === 0,
    (r, c) => (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0,
    (r, c) => ((r * c) % 2) + ((r * c) % 3) === 0,
    (r, c) => (((r * c) % 2) + ((r * c) % 3)) % 2 === 0,
    (r, c) => (((r + c) % 2) + ((r * c) % 3)) % 2 === 0,
  ];

  function applyMask(m, reserved, mask) {
    const size = m.length;
    const out = m.map((row) => row.slice());
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (!reserved[r][c] && MASKS[mask](r, c)) out[r][c] ^= 1;
    }
    return out;
  }

  function drawFormat(m, mask) {
    const size = m.length;
    const data = (0b00 << 3) | mask; // ECC level M = 00
    let rem = data;
    for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537);
    const bits = ((data << 10) | rem) ^ 0x5412;
    const bit = (i) => (bits >>> i) & 1;
    // First copy around top-left finder
    for (let i = 0; i <= 5; i++) m[i][8] = bit(i);
    m[7][8] = bit(6);
    m[8][8] = bit(7);
    m[8][7] = bit(8);
    for (let i = 9; i < 15; i++) m[8][14 - i] = bit(i);
    // Second copy
    for (let i = 0; i < 8; i++) m[8][size - 1 - i] = bit(i);
    for (let i = 8; i < 15; i++) m[size - 15 + i][8] = bit(i);
    m[size - 8][8] = 1;
  }

  function penalty(m) {
    const size = m.length;
    let score = 0;
    // Rule 1: runs of 5+ same color in rows/cols
    for (let pass = 0; pass < 2; pass++) {
      for (let a = 0; a < size; a++) {
        let runColor = -1, runLen = 0;
        for (let b = 0; b < size; b++) {
          const v = pass === 0 ? m[a][b] : m[b][a];
          if (v === runColor) { runLen++; if (runLen === 5) score += 3; else if (runLen > 5) score += 1; }
          else { runColor = v; runLen = 1; }
        }
      }
    }
    // Rule 2: 2x2 blocks
    for (let r = 0; r < size - 1; r++) for (let c = 0; c < size - 1; c++) {
      const v = m[r][c];
      if (v === m[r][c + 1] && v === m[r + 1][c] && v === m[r + 1][c + 1]) score += 3;
    }
    // Rule 3: finder-like patterns 1011101 0000
    const p1 = [1, 0, 1, 1, 1, 0, 1, 0, 0, 0, 0];
    const p2 = [0, 0, 0, 0, 1, 0, 1, 1, 1, 0, 1];
    const match = (get, start) => {
      let a = true, b = true;
      for (let i = 0; i < 11; i++) { const v = get(start + i); if (v !== p1[i]) a = false; if (v !== p2[i]) b = false; }
      return a || b;
    };
    for (let a = 0; a < size; a++) for (let b = 0; b <= size - 11; b++) {
      if (match((i) => m[a][i], b)) score += 40;
      if (match((i) => m[i][a], b)) score += 40;
    }
    // Rule 4: dark proportion
    let dark = 0;
    for (const row of m) for (const v of row) dark += v;
    const total = size * size;
    const k = Math.ceil(Math.abs(dark * 20 - total * 10) / total) - 1;
    score += Math.max(0, k) * 10;
    return score;
  }

  function matrix(text) {
    const bytes = Array.from(Buffer.from(String(text), "utf8"));
    let version = 0;
    for (let v = 1; v <= 10; v++) {
      const headerBits = 4 + (v < 10 ? 8 : 16);
      if (bytes.length * 8 + headerBits <= dataCapacity(v) * 8) { version = v; break; }
    }
    if (!version) throw new Error("Text too long for QR code");
    const size = 17 + 4 * version;
    const base = newMatrix(size);
    drawFunctionPatterns(base, version);
    const reserved = base.map((row) => row.map((v) => v !== null));
    placeData(base, reserved, addEccAndInterleave(encodeData(bytes, version), version));
    let best = null, bestScore = Infinity, bestMask = 0;
    for (let mask = 0; mask < 8; mask++) {
      const cand = applyMask(base, reserved, mask);
      drawFormat(cand, mask);
      const s = penalty(cand);
      if (s < bestScore) { bestScore = s; best = cand; bestMask = mask; }
    }
    return { modules: best, size, version, mask: bestMask };
  }

  function svg(text, opts = {}) {
    const { modules, size } = matrix(text);
    const quiet = opts.quiet ?? 4;
    const dark = opts.dark || "#120c08";
    const light = opts.light || "#fff6dc";
    const dim = size + quiet * 2;
    let path = "";
    for (let r = 0; r < size; r++) for (let c = 0; c < size; c++) {
      if (modules[r][c]) path += "M" + (c + quiet) + " " + (r + quiet) + "h1v1h-1z";
    }
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ' + dim + " " + dim + '" shape-rendering="crispEdges" role="img" aria-label="QR code">' +
      '<rect width="100%" height="100%" fill="' + light + '"/><path d="' + path + '" fill="' + dark + '"/></svg>';
  }

  return { matrix, svg };
})();


// ---------- Game rules ----------
const LADDER = [
  { points: 100, safeHaven: false, label: "100" },
  { points: 250, safeHaven: false, label: "250" },
  { points: 500, safeHaven: false, label: "500" },
  { points: 1000, safeHaven: true, label: "1,000" },
  { points: 2500, safeHaven: false, label: "2,500" },
  { points: 5000, safeHaven: false, label: "5,000" },
  { points: 10000, safeHaven: true, label: "10,000" },
  { points: 25000, safeHaven: false, label: "25,000" },
  { points: 50000, safeHaven: false, label: "50,000" },
  { points: 100000, safeHaven: false, label: "100,000" },
];
const CRITIC_REWARD = 500;
const MIN_CRITICS = 1;
const MAX_CRITICS = 8;
const MAX_PLAYERS = 12;
const ONLINE_MS = 15000;

function safeHavenForRung(i) { if (i >= 6) return 10000; if (i >= 3) return 1000; return 0; }
function suggestedTier(next) { if (next <= 2) return "easy"; if (next <= 5) return "medium"; if (next <= 7) return "hard"; return "wildcard"; }
function truthVotesNeeded(n) { void n; return 1; } // 1+ Truth vote lets a bluffing Contestant survive; only a unanimous Bluff catches them.

class GameError extends Error {
  constructor(message, status = 400) { super(message); this.status = status; }
}

const rooms = new Map();
const MAX_ROOMS = 250;
const ROOM_TTL_MS = 3 * 60 * 60 * 1000;
const ROOM_CREATE_WINDOW_MS = 60 * 1000;
const ROOM_CREATE_MAX = 8;
const MAX_CUSTOM_QUESTIONS = 40;
const roomCreateHits = new Map();
const now = () => Date.now();
const newId = () => crypto.randomBytes(8).toString("hex");
const newToken = () => crypto.randomBytes(16).toString("hex");
const hashToken = (t) => crypto.createHash("sha256").update(String(t)).digest("hex");
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ";

function newCode() {
  for (let tries = 0; tries < 500; tries++) {
    let code = "";
    for (let i = 0; i < 4; i++) code += CODE_ALPHABET[crypto.randomInt(CODE_ALPHABET.length)];
    if (!rooms.has(code)) return code;
  }
  throw new GameError("Could not create a room code.", 500);
}

function normalizeCode(raw) { return String(raw || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); }
function cleanName(raw) { return String(raw || "").replace(/\s+/g, " ").trim().slice(0, 18); }

function emptyScore(p) {
  return { playerId: p.id, name: p.name, hotSeatPoints: 0, criticPoints: 0, totalPoints: 0, callsCorrect: 0, callsTotal: 0 };
}
function refreshTotals(s) { s.totalPoints = s.hotSeatPoints + s.criticPoints; }


function clientIp(req) {
  const fwd = String((req && req.headers && req.headers["x-forwarded-for"]) || "").split(",")[0].trim();
  return fwd || (req && req.socket && req.socket.remoteAddress) || "unknown";
}

function roomLastActive(state) {
  let last = state.updatedAt || state.createdAt || 0;
  for (const p of state.players) last = Math.max(last, p.lastSeen || 0);
  return last;
}

function sweepRooms() {
  const cutoff = now() - ROOM_TTL_MS;
  for (const [code, state] of rooms) {
    if (roomLastActive(state) < cutoff) rooms.delete(code);
  }
  const hitCutoff = now() - ROOM_CREATE_WINDOW_MS;
  for (const [ip, hits] of roomCreateHits) {
    const kept = hits.filter((t) => t >= hitCutoff);
    if (kept.length) roomCreateHits.set(ip, kept);
    else roomCreateHits.delete(ip);
  }
}

function allowRoomCreate(req) {
  sweepRooms();
  if (rooms.size >= MAX_ROOMS) throw new GameError("Too many games are open right now. Try again in a bit.", 429);
  const ip = clientIp(req);
  const t = now();
  const hits = (roomCreateHits.get(ip) || []).filter((x) => t - x < ROOM_CREATE_WINDOW_MS);
  if (hits.length >= ROOM_CREATE_MAX) throw new GameError("Too many rooms created from this device. Wait a minute and try again.", 429);
  hits.push(t);
  roomCreateHits.set(ip, hits);
}

function createRoom() {
  const code = newCode();
  const state = {
    code, createdAt: now(), updatedAt: now(), phase: "lobby", players: [], scores: {},
    usedQuestionIds: [], customQuestions: [], currentRung: -1, runPoints: 0, bankedThisRun: 0,
    round: null, lastSafeHaven: 0, roundNumber: 0,
    hostNote: "Scan the QR code. Everyone picks Host, Contestant, or Critic on their phone.",
  };
  rooms.set(code, state);
  return state;
}

function getRoom(rawCode) {
  const code = normalizeCode(rawCode);
  if (code.length !== 4) throw new GameError("Enter a 4-letter room code.");
  const state = rooms.get(code);
  if (!state) throw new GameError("Room " + code + " was not found. Check the code, or the laptop may have restarted the game.", 404);
  return state;
}

function touch(state) { state.updatedAt = now(); }
function seatsOpen(state) { return state.phase === "lobby" || state.phase === "run_over"; }
function hostOf(state) { return state.players.find((p) => p.role === "host"); }
function criticsOf(state) { return state.players.filter((p) => p.role === "guesser"); }
function contestantOf(state) {
  const c = state.players.find((p) => p.role === "contestant");
  if (!c) throw new GameError("Pick a Contestant for the Hot Seat.");
  return c;
}
function criticsReady(n) { return n >= MIN_CRITICS && n <= MAX_CRITICS; }
function requireHost(p) { if (p.role !== "host") throw new GameError("Only the Host can do that.", 403); }

function findPlayer(state, playerId, token) {
  const p = state.players.find((x) => x.id === playerId);
  if (!p || !token || p.tokenHash !== hashToken(token)) throw new GameError("Could not reconnect. Join again with your name.", 401);
  p.lastSeen = now();
  return p;
}

function joinRoom(state, name, existing) {
  if (existing && existing.playerId && existing.token) {
    const p = state.players.find((x) => x.id === existing.playerId);
    if (p && p.tokenHash === hashToken(existing.token)) {
      p.lastSeen = now();
      if (name) p.name = cleanName(name) || p.name;
      if (state.scores[p.id]) state.scores[p.id].name = p.name;
      touch(state);
      return { playerId: p.id, token: existing.token };
    }
  }
  const cleaned = cleanName(name);
  if (!cleaned) throw new GameError("Enter a name to join.");
  if (state.players.length >= MAX_PLAYERS) throw new GameError("This room is full.");
  if (state.players.some((p) => p.name.toLowerCase() === cleaned.toLowerCase())) throw new GameError("That name is already in this room.");
  const token = newToken();
  const p = { id: newId(), tokenHash: hashToken(token), name: cleaned, role: "lobby", connectedAt: now(), lastSeen: now() };
  state.players.push(p);
  state.scores[p.id] = emptyScore(p);
  touch(state);
  return { playerId: p.id, token };
}

function applyRole(state, target, role) {
  if (target.role === role) return;
  if (role === "host") {
    const h = hostOf(state);
    if (h && h.id !== target.id) throw new GameError("The Host seat is filled. Ask them to step back to the Lobby first.");
  }
  if (role === "contestant") {
    const c = state.players.find((p) => p.role === "contestant");
    if (c && c.id !== target.id) throw new GameError("The Hot Seat is filled. Ask them to step out first.");
  }
  if (role === "guesser" && criticsOf(state).filter((p) => p.id !== target.id).length >= MAX_CRITICS) {
    throw new GameError("All 8 Critic seats are filled.");
  }
  target.role = role;
}

function claimRole(state, actor, role) {
  if (!seatsOpen(state)) throw new GameError("Roles can change in the lobby or after a Hot Seat run.");
  if (!["host", "contestant", "guesser", "lobby"].includes(role)) throw new GameError("Pick Host, Contestant, Critic, or Lobby.");
  applyRole(state, actor, role);
  const label = role === "contestant" ? "Contestant" : role === "guesser" ? "Critic" : "Host";
  state.hostNote = role === "lobby" ? actor.name + " stepped back to the Lobby." : actor.name + " claimed " + label + ".";
  touch(state);
}

function setRole(state, actor, targetId, role) {
  if (!seatsOpen(state)) throw new GameError("Roles can change in the lobby or after a Hot Seat run.");
  const target = state.players.find((p) => p.id === targetId);
  if (!target) throw new GameError("Player not found.");
  if (actor.id !== target.id) requireHost(actor);
  if (!["host", "contestant", "guesser", "lobby"].includes(role)) throw new GameError("Pick Host, Contestant, Critic, or Lobby.");
  if (role === "host" && actor.role === "host" && target.id !== actor.id) actor.role = "lobby";
  applyRole(state, target, role);
  touch(state);
}

function leaveRoom(state, actor) {
  if (!seatsOpen(state) && actor.role !== "lobby") {
    // Mid-run: keep the seat so they can come back; just mark them away.
    actor.lastSeen = 0;
    return;
  }
  state.players = state.players.filter((p) => p.id !== actor.id);
  delete state.scores[actor.id];
  state.hostNote = actor.name + " left the room.";
  touch(state);
}

function allQuestions(state) { return [...state.customQuestions, ...TRIVIA]; }

const QUESTION_TIERS = ["easy", "medium", "hard", "wildcard"];
// Process-wide memory so a brand-new room still prefers questions that recent games have not used.
const recentQuestionIdsByTier = { easy: [], medium: [], hard: [], wildcard: [] };

function fisherYates(list) {
  const arr = list.slice();
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

function questionsInTier(state, tier) {
  return allQuestions(state).filter((q) => q.tier === tier);
}

function rememberQuestion(question) {
  const tier = QUESTION_TIERS.includes(question.tier) ? question.tier : "medium";
  const recent = recentQuestionIdsByTier[tier];
  if (!recent.includes(question.id)) recent.push(question.id);
}

function pickQuestion(state, tier) {
  const preferredTier = QUESTION_TIERS.includes(tier) ? tier : suggestedTier(Math.max(state.currentRung + 1, 1));
  let pool = questionsInTier(state, preferredTier);
  if (!pool.length) pool = allQuestions(state);
  if (!pool.length) throw new GameError("No questions available.");

  // Stay inside the requested tier. Only reshuffle that tier after every question in it has been used in this room.
  let roomUnused = pool.filter((q) => !state.usedQuestionIds.includes(q.id));
  if (!roomUnused.length) {
    const tierIds = new Set(pool.map((q) => q.id));
    state.usedQuestionIds = state.usedQuestionIds.filter((id) => !tierIds.has(id));
    roomUnused = pool.slice();
  }

  const recent = recentQuestionIdsByTier[preferredTier] || [];
  let fresh = roomUnused.filter((q) => !recent.includes(q.id));
  if (!fresh.length) {
    // This room still has unused questions, but they were used in other recent games.
    // If the whole tier has now been seen, clear the process-wide memory and reshuffle.
    if (pool.every((q) => recent.includes(q.id))) recentQuestionIdsByTier[preferredTier] = [];
    fresh = roomUnused;
  }

  const q = fisherYates(fresh)[0];
  if (!q) throw new GameError("No questions available.");
  state.usedQuestionIds.push(q.id);
  rememberQuestion(q);
  return q;
}

function resetRun(state) {
  state.currentRung = -1;
  state.runPoints = 0;
  state.bankedThisRun = 0;
  state.lastSafeHaven = 0;
}

function beginRound(state, question, note) {
  state.roundNumber += 1;
  state.round = { question, claimedIndex: null, contestantCorrect: null, votes: {}, revealed: false, climbed: null, caught: null, truthVotes: null };
  state.phase = "answering";
  state.hostNote = note;
  touch(state);
}

function ensureSeats(state) {
  if (!hostOf(state)) throw new GameError("Someone needs to claim Host.");
  contestantOf(state);
  if (!criticsReady(criticsOf(state).length)) throw new GameError("Need 1 to 8 Critics.");
}

function startGame(state, actor) {
  requireHost(actor);
  if (!seatsOpen(state) && state.phase !== "reveal") throw new GameError("Start from the lobby or after a run.");
  ensureSeats(state);
  if (seatsOpen(state)) { resetRun(state); state.round = null; }
  beginRound(state, pickQuestion(state), "Contestant is answering. Critics wait.");
}

function startQuestion(state, actor, tier) {
  requireHost(actor);
  if (["answering", "explaining", "voting"].includes(state.phase)) throw new GameError("Finish the current question first.");
  if (state.phase === "decision") throw new GameError("Contestant must Keep Going or Bank first.");
  if (state.phase === "run_over") resetRun(state);
  ensureSeats(state);
  beginRound(state, pickQuestion(state, tier), "Contestant is answering. Critics wait.");
}

function addCustomQuestion(state, actor, prompt, choices, correctIndex, tier) {
  requireHost(actor);
  const cleanPrompt = String(prompt || "").trim().slice(0, 220);
  const cleanChoices = (Array.isArray(choices) ? choices : []).map((c) => String(c || "").trim().slice(0, 80));
  correctIndex = Number(correctIndex);
  if (cleanPrompt.length < 4) throw new GameError("Write a custom question.");
  if (cleanChoices.length !== 4 || cleanChoices.some((c) => !c)) throw new GameError("Custom questions need 4 answers.");
  if (!(correctIndex >= 0 && correctIndex <= 3)) throw new GameError("Pick the correct answer.");
  if (state.customQuestions.length >= MAX_CUSTOM_QUESTIONS) throw new GameError("This room already has enough custom questions.");
  if (!["easy", "medium", "hard", "wildcard"].includes(tier)) tier = "medium";
  const q = { id: "c-" + newId(), tier, prompt: cleanPrompt, choices: cleanChoices, correctIndex, custom: true };
  state.customQuestions.push(q);
  if (state.phase === "lobby" || state.phase === "run_over" || state.phase === "reveal") {
    if (state.phase === "run_over") resetRun(state);
    ensureSeats(state);
    state.usedQuestionIds.push(q.id);
    rememberQuestion(q);
    beginRound(state, q, "Custom question is live.");
  } else {
    state.hostNote = "Custom question saved for later.";
    touch(state);
  }
}

function submitAnswer(state, actor, choiceIndex) {
  if (actor.role !== "contestant") throw new GameError("Only the Contestant answers.", 403);
  if (state.phase !== "answering" || !state.round) throw new GameError("No question is open.");
  choiceIndex = Number(choiceIndex);
  if (!(choiceIndex >= 0 && choiceIndex <= 3)) throw new GameError("Pick one of the 4 answers.");
  state.round.claimedIndex = choiceIndex;
  state.round.contestantCorrect = choiceIndex === state.round.question.correctIndex;
  state.phase = "explaining";
  state.hostNote = "Contestant is explaining out loud. Open voting when ready.";
  touch(state);
}

function openVoting(state, actor) {
  requireHost(actor);
  if (state.phase !== "explaining" || !state.round) throw new GameError("Wait for the Contestant to lock an answer.");
  state.phase = "voting";
  state.hostNote = "Critics are voting privately.";
  touch(state);
}

function submitVote(state, actor, vote) {
  if (actor.role !== "guesser") throw new GameError("Only Critics vote.", 403);
  if (state.phase !== "voting" || !state.round) throw new GameError("Voting is not open.");
  if (vote !== "truth" && vote !== "bluff") throw new GameError("Vote Truth or Bluff.");
  state.round.votes[actor.id] = vote;
  const locked = criticsOf(state).filter((g) => state.round.votes[g.id]).length;
  state.hostNote = locked + " of " + criticsOf(state).length + " Critics locked in.";
  touch(state);
}

function awardHotSeat(state, points) {
  const c = contestantOf(state);
  const s = state.scores[c.id] || emptyScore(c);
  s.hotSeatPoints += points;
  refreshTotals(s);
  state.scores[c.id] = s;
  state.bankedThisRun = points;
}

const fmt = (n) => n.toLocaleString("en-US");

function reveal(state, actor) {
  requireHost(actor);
  if (state.phase !== "voting" || !state.round) throw new GameError("Voting is not open.");
  const critics = criticsOf(state);
  if (critics.some((g) => !state.round.votes[g.id])) throw new GameError("Wait until every Critic locks in.");
  const toldTruth = Boolean(state.round.contestantCorrect);
  const truthVotes = critics.filter((g) => state.round.votes[g.id] === "truth").length;
  let climbed = false, caught = false;
  if (toldTruth) climbed = true;
  else if (truthVotes >= truthVotesNeeded(critics.length)) climbed = true;
  else caught = true;

  for (const g of critics) {
    const vote = state.round.votes[g.id];
    const accurate = toldTruth ? vote === "truth" : vote === "bluff";
    const s = state.scores[g.id] || emptyScore(g);
    s.callsTotal += 1;
    if (accurate) { s.callsCorrect += 1; s.criticPoints += CRITIC_REWARD; }
    refreshTotals(s);
    state.scores[g.id] = s;
  }
  Object.assign(state.round, { revealed: true, climbed, caught, truthVotes });

  if (climbed) {
    state.currentRung += 1;
    state.runPoints = LADDER[state.currentRung] ? LADDER[state.currentRung].points : state.runPoints;
    state.lastSafeHaven = safeHavenForRung(state.currentRung);
    if (state.currentRung >= LADDER.length - 1) {
      awardHotSeat(state, state.runPoints);
      state.phase = "run_over";
      state.hostNote = "Top of the ladder! " + contestantOf(state).name + " banked " + fmt(state.runPoints) + " pts.";
    } else {
      state.phase = "decision";
      state.hostNote = "Contestant chooses Keep Going or Bank & Walk Away.";
    }
  } else {
    const consolation = safeHavenForRung(state.currentRung);
    awardHotSeat(state, consolation);
    state.runPoints = consolation;
    state.lastSafeHaven = consolation;
    state.phase = "run_over";
    state.hostNote = "Caught bluffing (unanimous Bluff). Dropped to " + fmt(consolation) + " pts.";
  }
  touch(state);
}

function keepGoing(state, actor) {
  if (actor.role !== "contestant") throw new GameError("Only the Contestant decides.", 403);
  if (state.phase !== "decision") throw new GameError("No decision is open.");
  state.phase = "reveal";
  state.hostNote = "Contestant is keeping going. Host: start the next question.";
  touch(state);
}

function bankAndWalk(state, actor) {
  if (actor.role !== "contestant") throw new GameError("Only the Contestant decides.", 403);
  if (state.phase !== "decision") throw new GameError("No decision is open.");
  awardHotSeat(state, state.runPoints);
  state.phase = "run_over";
  state.hostNote = actor.name + " banked " + fmt(state.runPoints) + " pts and walked away.";
  touch(state);
}

function rotateHotSeat(state, actor, nextId) {
  requireHost(actor);
  if (!seatsOpen(state) && state.phase !== "reveal") throw new GameError("Rotate after a reveal or when a run ends.");
  const eligible = state.players.filter((p) => p.role !== "host");
  if (eligible.length < 2) throw new GameError("Need a Contestant and at least 1 Critic to rotate.");
  let next = nextId ? eligible.find((p) => p.id === nextId) : undefined;
  if (nextId && !next) throw new GameError("That player can't take the Hot Seat.");
  if (!next) {
    const current = state.players.find((p) => p.role === "contestant");
    const acc = (p) => { const s = state.scores[p.id]; return s && s.callsTotal ? s.callsCorrect / s.callsTotal : 0; };
    const ranked = [...eligible].sort((a, b) => acc(b) - acc(a) || ((state.scores[b.id] || {}).criticPoints || 0) - ((state.scores[a.id] || {}).criticPoints || 0));
    next = ranked.find((p) => !current || p.id !== current.id) || ranked[0];
  }
  for (const p of state.players) {
    if (p.role === "host") continue;
    p.role = p.id === next.id ? "contestant" : "guesser";
  }
  const critics = criticsOf(state);
  if (critics.length > MAX_CRITICS) for (const extra of critics.slice(MAX_CRITICS)) extra.role = "lobby";
  resetRun(state);
  state.round = null;
  state.phase = "lobby";
  state.hostNote = next.name + " is next in the Hot Seat.";
  touch(state);
}

function scoresSorted(state) {
  return Object.values(state.scores)
    .map((s) => ({ ...s, guesserPoints: s.criticPoints }))
    .sort((a, b) => b.totalPoints - a.totalPoints || a.name.localeCompare(b.name));
}

function seatsOf(state) {
  return {
    host: state.players.filter((p) => p.role === "host").length,
    contestant: state.players.filter((p) => p.role === "contestant").length,
    guesser: criticsOf(state).length,
  };
}

function canStartOf(state) {
  const s = seatsOf(state);
  return s.host === 1 && s.contestant === 1 && criticsReady(s.guesser);
}

function playersPublic(state) {
  const round = state.round;
  return state.players.map((p) => ({ id: p.id, name: p.name, role: p.role, online: now() - p.lastSeen < ONLINE_MS, voted: Boolean(round && round.votes[p.id]) }));
}

function revealPublic(state) {
  const round = state.round;
  if (!round || !round.revealed || round.claimedIndex === null) return null;
  const toldTruth = Boolean(round.contestantCorrect);
  return {
    votes: criticsOf(state).map((g) => {
      const vote = round.votes[g.id] || "bluff";
      return { playerId: g.id, name: g.name, vote, accurate: toldTruth ? vote === "truth" : vote === "bluff" };
    }),
    correctIndex: round.question.correctIndex,
    correctAnswer: round.question.choices[round.question.correctIndex] || "",
    claimedIndex: round.claimedIndex,
    claimedAnswer: round.question.choices[round.claimedIndex] || "",
    toldTruth,
    climbed: Boolean(round.climbed),
    caught: Boolean(round.caught),
    truthVotes: round.truthVotes || 0,
    truthVotesNeeded: truthVotesNeeded(criticsOf(state).length),
    bankedThisRun: state.bankedThisRun,
  };
}

function questionPublic(state) {
  const r = state.round;
  return r ? { prompt: r.question.prompt, choices: [...r.question.choices], tier: r.question.tier, custom: Boolean(r.question.custom) } : null;
}

function publicView(state, viewer) {
  const role = viewer.role;
  const round = state.round;
  const claimedIndex = round && round.claimedIndex !== null ? round.claimedIndex : null;
  const claimedAnswer = claimedIndex !== null ? round.question.choices[claimedIndex] : null;
  const secretVisible = Boolean(round && round.contestantCorrect !== null) && (role === "contestant" || role === "host") && state.phase !== "answering";
  const critics = criticsOf(state);
  return {
    code: state.code,
    phase: state.phase,
    you: { id: viewer.id, name: viewer.name, role: viewer.role, voted: Boolean(round && round.votes[viewer.id]), myVote: round && round.votes[viewer.id] ? round.votes[viewer.id] : null },
    players: playersPublic(state),
    scores: scoresSorted(state),
    ladder: LADDER.map((r) => ({ ...r })),
    currentRung: state.currentRung,
    runPoints: state.runPoints,
    bankedThisRun: state.bankedThisRun,
    lastSafeHaven: state.lastSafeHaven,
    roundNumber: state.roundNumber,
    question: questionPublic(state),
    claimedIndex: state.phase === "answering" ? null : claimedIndex,
    claimedAnswer: state.phase === "answering" ? null : claimedAnswer,
    secretResult: secretVisible ? (round.contestantCorrect ? "right" : "wrong") : null,
    votesLocked: round ? critics.filter((g) => round.votes[g.id]).length : 0,
    guesserCount: critics.length,
    truthVotesNeeded: truthVotesNeeded(critics.length),
    reveal: revealPublic(state),
    canStart: canStartOf(state),
    unusedQuestions: allQuestions(state).filter((q) => !state.usedQuestionIds.includes(q.id)).length,
    hostNote: state.hostNote,
    seats: seatsOf(state),
    hostCorrectIndex: role === "host" && round ? round.question.correctIndex : null,
    hostVotes: role === "host" && round ? critics.map((g) => ({ playerId: g.id, name: g.name, vote: round.votes[g.id] || null })) : null,
    lanUrl: currentBaseUrl(),
    joinUrl: joinUrlFor(state.code),
  };
}

// Spoiler-free stage view: never includes correctIndex / correctness / secret results,
// and hides Critic votes until every active Critic has locked in (or the Host reveals).
function stageView(state) {
  const round = state.round;
  const critics = criticsOf(state);
  const claimedIndex = round && round.claimedIndex !== null && state.phase !== "answering" ? round.claimedIndex : null;
  const claimedAnswer = claimedIndex !== null ? round.question.choices[claimedIndex] : null;
  const votesLocked = round ? critics.filter((g) => round.votes[g.id]).length : 0;
  const revealed = Boolean(round && round.revealed);
  const votesRevealed = revealed || (critics.length > 0 && votesLocked >= critics.length && (state.phase === "voting"));
  const contestant = state.players.find((p) => p.role === "contestant");
  return {
    code: state.code,
    phase: state.phase,
    players: playersPublic(state),
    scores: scoresSorted(state),
    ladder: LADDER.map((r) => ({ ...r })),
    currentRung: state.currentRung,
    runPoints: state.runPoints,
    bankedThisRun: state.bankedThisRun,
    lastSafeHaven: state.lastSafeHaven,
    roundNumber: state.roundNumber,
    question: questionPublic(state),
    claimedIndex,
    claimedAnswer,
    criticCards: critics.map((g) => ({
      playerId: g.id,
      name: g.name,
      locked: Boolean(round && round.votes[g.id]),
      vote: votesRevealed && round ? round.votes[g.id] || null : null,
    })),
    votesLocked,
    votesRevealed,
    reveal: revealPublic(state),
    canStart: canStartOf(state),
    seats: seatsOf(state),
    hostNote: state.hostNote,
    contestantName: contestant ? contestant.name : null,
    truthVotesNeeded: truthVotesNeeded(critics.length),
    lanUrl: currentBaseUrl(),
    joinUrl: joinUrlFor(state.code),
  };
}

function runAction(state, actor, body) {
  switch (body.type) {
    case "claimRole": claimRole(state, actor, body.role); break;
    case "setRole": setRole(state, actor, body.targetId, body.role); break;
    case "startGame": startGame(state, actor); break;
    case "startQuestion": startQuestion(state, actor, body.tier); break;
    case "customQuestion": addCustomQuestion(state, actor, body.prompt, body.choices, body.correctIndex, body.tier); break;
    case "submitAnswer": submitAnswer(state, actor, body.choiceIndex); break;
    case "openVoting": openVoting(state, actor); break;
    case "submitVote": submitVote(state, actor, body.vote); break;
    case "reveal": reveal(state, actor); break;
    case "keepGoing": keepGoing(state, actor); break;
    case "bank": bankAndWalk(state, actor); break;
    case "rotate": rotateHotSeat(state, actor, body.nextContestantId); break;
    case "leave": leaveRoom(state, actor); break;
    default: throw new GameError("Unknown action.");
  }
}

// ---------- Network ----------
function isPrivate(ip) {
  return /^192\.168\./.test(ip) || /^10\./.test(ip) || /^172\.(1[6-9]|2\d|3[01])\./.test(ip);
}

function detectLanIp() {
  if (process.env.HOST_IP) return process.env.HOST_IP;
  const ifaces = os.networkInterfaces();
  const candidates = [];
  for (const name of Object.keys(ifaces)) {
    for (const info of ifaces[name] || []) {
      const family = info.family === "IPv4" || info.family === 4;
      if (!family || info.internal) continue;
      if (/^169\.254\./.test(info.address)) continue;
      let score = 0;
      if (name === "en0") score += 100;
      else if (name === "en1") score += 80;
      else if (/^en\d+$/.test(name)) score += 40;
      if (/^(utun|awdl|llw|bridge|docker|br-|veth|vmnet|vbox)/i.test(name)) score -= 60;
      if (/^192\.168\./.test(info.address)) score += 30;
      else if (/^10\./.test(info.address)) score += 20;
      else if (isPrivate(info.address)) score += 15;
      candidates.push({ name, address: info.address, score });
    }
  }
  candidates.sort((a, b) => b.score - a.score);
  return candidates.length ? candidates[0].address : "127.0.0.1";
}

let PORT = 0;
let LAN_IP = detectLanIp();
let LAN_URL = "";

// True when running on Render (Render sets RENDER=true plus RENDER_EXTERNAL_URL etc.).
const ON_RENDER = Boolean(process.env.RENDER || process.env.RENDER_EXTERNAL_URL || process.env.RENDER_SERVICE_ID);

function cleanBaseUrl(value) {
  const v = String(value || "").trim().replace(/\/+$/, "");
  return /^https?:\/\/[^\s\/]+$/i.test(v) ? v : "";
}
const ENV_PUBLIC_URL = cleanBaseUrl(process.env.PUBLIC_URL) || cleanBaseUrl(process.env.RENDER_EXTERNAL_URL);

// Is this Host header a public hostname (not localhost / a LAN IP / a .local name)?
function hostName(hostHeader) {
  let h = String(hostHeader || "").trim().toLowerCase();
  if (!h) return "";
  if (h.startsWith("[")) { const end = h.indexOf("]"); h = end > 0 ? h.slice(1, end) : h.slice(1); } // [::1]:3000
  else h = h.replace(/:\d+$/, "");
  return h;
}

function isPublicHost(hostHeader) {
  const h = hostName(hostHeader);
  if (!h || h === "localhost" || h.endsWith(".localhost") || h.endsWith(".local")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(h)) {
    if (isPrivate(h) || /^127\./.test(h) || /^169\.254\./.test(h) || /^0\./.test(h)) return false;
    return true;
  }
  if (h.includes(":")) return false; // bare IPv6
  return h.includes(".");
}

function isProviderHost(hostHeader) {
  const h = hostName(hostHeader);
  return h.endsWith(".vercel.app") || h.endsWith(".vercel.sh");
}

function hostFromUrl(value) {
  try { return new URL(String(value || "")).host; } catch (e) { return ""; }
}

// Per-request public base URL, so concurrent requests never mix URLs.
const requestStore = new AsyncLocalStorage();

function baseUrlForRequest(req) {
  if (ENV_PUBLIC_URL) return ENV_PUBLIC_URL;
  const headers = (req && req.headers) || {};
  const candidates = [
    hostFromUrl(headers.origin),
    hostFromUrl(headers.referer),
    String(headers["x-forwarded-host"] || "").split(",")[0].trim(),
    String(headers.host || "").trim(),
  ];
  const publicHost = candidates.find((host) => isPublicHost(host) && !isProviderHost(host))
    || candidates.find((host) => isPublicHost(host));
  if (publicHost) {
    let proto = String(headers["x-forwarded-proto"] || "").split(",")[0].trim().toLowerCase();
    if (proto !== "http" && proto !== "https") proto = "https"; // public host behind the proxy is https
    return proto + "://" + publicHost;
  }
  // Local Wi-Fi play: keep showing the laptop's LAN address so phones can reach it.
  return LAN_URL;
}

function currentBaseUrl() {
  const store = requestStore.getStore();
  return (store && store.baseUrl) || ENV_PUBLIC_URL || LAN_URL;
}

function joinUrlFor(code) { return currentBaseUrl() + "/?room=" + code; }

// ---------- HTTP ----------
const PAGE = "<!doctype html><html lang=\"en\"><head><meta charset=\"utf-8\"><meta name=\"viewport\" content=\"width=device-width,initial-scale=1,viewport-fit=cover\"><meta name=\"theme-color\" content=\"#07060a\"><title>Hot Seat</title><style>" +
  "\n:root{--bg:#05040a;--surface:#100d1a;--surface2:#181327;--gold:#f6c445;--gold2:#ffe39a;--mag:#ff2d78;--crim:#ff4d5e;--emer:#2ee59d;--violet:#a78bfa;--cream:#fff7e6;--muted:#a79fba;--line:rgba(246,196,69,.22);--line2:rgba(255,255,255,.08);--shadow:0 20px 60px rgba(0,0,0,.55)}\n*{box-sizing:border-box;-webkit-tap-highlight-color:transparent}\nhtml,body{margin:0;min-height:100%}\nbody{font-family:\"Avenir Next\",\"Trebuchet MS\",\"Segoe UI\",system-ui,sans-serif;color:var(--cream);background:\n radial-gradient(ellipse 90% 50% at 50% -10%,rgba(246,196,69,.22),transparent 60%),\n radial-gradient(ellipse 60% 40% at 100% 100%,rgba(255,45,120,.16),transparent 60%),\n radial-gradient(ellipse 60% 40% at 0% 90%,rgba(46,229,157,.08),transparent 60%),var(--bg);background-attachment:fixed}\nbutton,input,select,textarea{font:inherit;color:inherit}\nbutton{cursor:pointer}\n.ital{font-style:italic}\nh1,h2,h3{margin:0;font-weight:900;font-style:italic;letter-spacing:-.01em}\n\n/* ---------- Phone shell ---------- */\n.app{width:min(460px,100%);margin:0 auto;min-height:100dvh;padding:14px 16px calc(210px + env(safe-area-inset-bottom));display:flex;flex-direction:column;gap:14px}\n.app.no-dock{padding-bottom:28px}\n.topbar{display:flex;align-items:center;justify-content:space-between;gap:8px}\n.topbar .who{font-style:italic;font-weight:900;font-size:18px;letter-spacing:.02em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.pill{display:inline-flex;align-items:center;gap:6px;border:1px solid var(--line);border-radius:999px;padding:7px 13px;font-size:12px;font-weight:800;font-style:italic;letter-spacing:.08em;text-transform:uppercase;color:var(--gold2);background:rgba(255,255,255,.04)}\nbutton.pill{cursor:pointer}\n.pill.role-host{background:rgba(246,196,69,.16);border-color:rgba(246,196,69,.5)}\n.pill.role-contestant{background:rgba(255,45,120,.16);border-color:rgba(255,45,120,.5);color:#ffb3cf}\n.pill.role-guesser{background:rgba(167,139,250,.16);border-color:rgba(167,139,250,.5);color:#d6ccff}\n.eyebrow{font-size:11px;font-weight:800;font-style:italic;letter-spacing:.22em;text-transform:uppercase;color:var(--gold)}\n.hero-q{font-size:26px;line-height:1.2;font-weight:800;font-style:normal;letter-spacing:-.005em;margin:6px 0 4px;color:#fff}\n.note{color:var(--muted);text-align:center;margin:0;line-height:1.4}\n.tiny{font-size:12px;color:var(--muted)}\n.error{color:#ffd0da;background:rgba(255,45,120,.14);border:1px solid rgba(255,45,120,.45);border-radius:14px;padding:10px 12px;text-align:center;font-weight:700}\n\n/* Landing */\n.landing{flex:1;display:flex;flex-direction:column;justify-content:center;gap:22px;padding:30px 0}\n.landing .eyebrow{text-align:center}\n.logo{text-align:center;font-size:76px;line-height:.9;font-weight:900;font-style:italic;letter-spacing:-.03em;color:var(--gold2);text-shadow:0 0 40px rgba(246,196,69,.45),4px 4px 0 rgba(255,45,120,.35);transform:skewX(-4deg)}\n.logo span{display:block}\n.landing-actions{display:flex;flex-direction:column;gap:12px}\n\n.card{background:linear-gradient(180deg,rgba(255,255,255,.045),rgba(255,255,255,.015));border:1px solid var(--line2);border-radius:24px;padding:18px;box-shadow:var(--shadow)}\n.card.glow{border-color:var(--line)}\nlabel{display:block;font-size:11px;font-weight:800;font-style:italic;letter-spacing:.16em;text-transform:uppercase;color:var(--gold);margin:0 0 6px}\ninput,select,textarea{width:100%;border:1px solid var(--line2);background:#0a0812;color:var(--cream);border-radius:16px;padding:15px 14px;margin-bottom:12px;outline:none;font-size:17px}\ninput:focus,textarea:focus,select:focus{border-color:var(--gold)}\n#code{font-style:italic;font-weight:900;letter-spacing:.3em;font-size:22px}\n\n.btn{width:100%;border:0;border-radius:18px;padding:17px 16px;font-weight:900;font-style:italic;letter-spacing:.03em;text-transform:uppercase;min-height:58px;font-size:17px;transition:transform .08s ease,filter .15s ease;box-shadow:0 8px 24px rgba(0,0,0,.35)}\n.btn:active{transform:scale(.97)}\n.btn-gold{background:linear-gradient(180deg,#ffe08a,#e0a526);color:#231806;box-shadow:0 10px 30px rgba(246,196,69,.28)}\n.btn-dark{background:rgba(255,255,255,.06);color:var(--cream);border:1px solid var(--line2);box-shadow:none}\n.btn-mag{background:linear-gradient(180deg,#ff5c97,#d6125a);color:#fff}\n.btn-violet{background:linear-gradient(180deg,#c4b5fd,#7c3aed);color:#fff}\n.btn-truth{background:linear-gradient(180deg,#5cf0b8,#16b97a);color:#032015}\n.btn-bluff{background:linear-gradient(180deg,#ff6b80,#e01e45);color:#fff}\n.btn-row{display:grid;grid-template-columns:1fr 1fr;gap:10px}\n.btn:disabled{opacity:.38;cursor:default;box-shadow:none}\n.gap{height:10px}\n\n/* sticky dock */\n.dock{position:fixed;left:0;right:0;bottom:0;z-index:15;padding:18px 16px calc(14px + env(safe-area-inset-bottom));background:linear-gradient(180deg,rgba(5,4,10,0),rgba(5,4,10,.92) 35%,#05040a);pointer-events:none}\n.dock-inner{width:min(428px,100%);margin:0 auto;display:flex;flex-direction:column;gap:10px;pointer-events:auto}\n.dock .btn{min-height:62px;font-size:19px}\n.dock .hint{text-align:center;font-size:13px;color:var(--muted);font-style:italic}\n\n/* seat picker */\n.seat-bar{display:flex;flex-direction:column;gap:8px}\n.seat-bar .tiny{text-align:center;font-style:italic}\n.seg{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;background:rgba(255,255,255,.04);border:1px solid var(--line2);border-radius:18px;padding:5px}\n.seg .btn{min-height:46px;padding:8px 2px;font-size:13px;white-space:nowrap;border-radius:13px;box-shadow:none}\n.seg .btn-dark{background:transparent;border-color:transparent}\n\n/* lobby */\n.room-hero{text-align:center;display:flex;flex-direction:column;align-items:center;gap:8px}\n.room-code{font-size:58px;font-weight:900;font-style:italic;letter-spacing:.18em;color:var(--gold2);line-height:1;text-shadow:0 0 30px rgba(246,196,69,.4);padding-left:.18em}\n.qr-card{text-align:center}\n.qr-frame{display:inline-flex;padding:10px;background:#fff7e6;border-radius:20px;box-shadow:0 0 0 3px rgba(246,196,69,.35),0 16px 40px rgba(0,0,0,.5)}\n.qr-frame img{display:block;width:200px;height:200px}\n.qr-big .qr-frame img{width:min(46vh,440px);height:min(46vh,440px)}\n.qr-code{font-size:28px;letter-spacing:.3em;margin:10px 0 4px;color:var(--gold2);font-weight:900;font-style:italic}\n.qr-url{margin:0;color:var(--muted);font-size:13px;word-break:break-all}\n.rule-pill{display:inline-block;font-size:12px;font-style:italic;font-weight:800;color:var(--gold2);border:1px dashed var(--line);border-radius:999px;padding:6px 12px}\n.roster{display:flex;flex-direction:column}\n.player{display:flex;justify-content:space-between;align-items:center;gap:8px;padding:11px 0;border-bottom:1px solid var(--line2)}\n.player:last-child{border-bottom:0}\n.player strong{font-size:16px}\n.role-chip{font-size:11px;font-weight:900;font-style:italic;letter-spacing:.1em;text-transform:uppercase;color:var(--muted);border:1px solid var(--line2);border-radius:999px;padding:5px 10px}\n.role-chip.host{color:var(--gold2);border-color:rgba(246,196,69,.45)}\n.role-chip.contestant{color:#ffb3cf;border-color:rgba(255,45,120,.45)}\n.role-chip.guesser{color:#d6ccff;border-color:rgba(167,139,250,.45)}\n.player select{width:130px;margin:0;padding:9px 10px;font-size:14px;border-radius:12px}\n\n/* choices */\n.choices{display:flex;flex-direction:column;gap:10px;margin-top:12px}\n.choice{width:100%;text-align:left;padding:14px;border-radius:18px;border:1px solid var(--line2);background:linear-gradient(180deg,rgba(255,255,255,.05),rgba(255,255,255,.02));color:var(--cream);font-weight:700;font-size:17px;display:flex;gap:12px;align-items:center;min-height:62px;transition:transform .08s ease,border-color .2s}\nbutton.choice:active{transform:scale(.98);border-color:var(--gold)}\n.choice .ltr{flex:0 0 38px;height:38px;border-radius:12px;display:grid;place-items:center;background:rgba(246,196,69,.14);color:var(--gold2);font-weight:900;font-style:italic;font-size:18px}\n.choice.claimed{border-color:var(--gold);background:rgba(246,196,69,.12);box-shadow:0 0 0 2px rgba(246,196,69,.25)}\n.choice.correct{border-color:var(--emer);box-shadow:inset 0 0 0 1px rgba(46,229,157,.6)}\n.choice.dim{opacity:.5}\n.tag{font-size:10px;font-weight:900;font-style:italic;letter-spacing:.1em;text-transform:uppercase;margin-left:auto;white-space:nowrap;border-radius:999px;padding:4px 8px;background:rgba(255,255,255,.06)}\n\n.secret{text-align:center;border-radius:22px;padding:18px 14px;font-weight:900;font-style:italic}\n.secret .big{font-size:38px;line-height:1;letter-spacing:-.01em}\n.secret .sub{font-size:16px;margin-top:6px;opacity:.9}\n.secret-right{background:linear-gradient(180deg,rgba(46,229,157,.22),rgba(46,229,157,.08));color:var(--emer);border:1px solid rgba(46,229,157,.45)}\n.secret-wrong{background:linear-gradient(180deg,rgba(255,45,120,.22),rgba(255,45,120,.08));color:#ff7aa6;border:1px solid rgba(255,45,120,.45)}\n.claimed-card{margin-top:10px}\n\n/* stamps */\n.stamp-wrap{display:flex;justify-content:center;padding:6px 0 2px}\n.stamp{display:inline-block;font-weight:900;font-style:italic;font-size:38px;letter-spacing:.02em;padding:6px 22px;border:4px solid currentColor;border-radius:14px;transform:rotate(-7deg);animation:stamp .45s cubic-bezier(.2,1.4,.4,1) both;text-transform:uppercase;line-height:1.05;text-align:center}\n.stamp small{display:block;font-size:16px;letter-spacing:.18em;opacity:.9}\n.stamp.truth,.stamp.climbed{color:var(--emer);box-shadow:0 0 40px rgba(46,229,157,.25)}\n.stamp.survived{color:var(--gold2);box-shadow:0 0 40px rgba(246,196,69,.3)}\n.stamp.caught,.stamp.bluff{color:var(--crim);box-shadow:0 0 40px rgba(255,77,94,.3)}\n@keyframes stamp{0%{transform:rotate(-7deg) scale(2.2);opacity:0}100%{transform:rotate(-7deg) scale(1);opacity:1}}\n.reveal-lines{text-align:center;display:flex;flex-direction:column;gap:4px}\n.reveal-lines .ans{font-size:22px;font-weight:800}\n.vote-list{display:flex;flex-wrap:wrap;gap:8px;justify-content:center;margin-top:6px}\n.vote-chip{border-radius:14px;padding:8px 12px;border:1px solid var(--line2);background:rgba(255,255,255,.04);text-align:center;min-width:92px}\n.vote-chip b{display:block;font-size:14px}\n.vote-chip span{font-size:12px;font-weight:900;font-style:italic;letter-spacing:.06em}\n.vote-chip.truth{border-color:rgba(46,229,157,.5)}.vote-chip.truth span{color:var(--emer)}\n.vote-chip.bluff{border-color:rgba(255,77,94,.5)}.vote-chip.bluff span{color:var(--crim)}\n.vote-chip.waiting span{color:var(--muted)}\n.vote-chip.locked span{color:var(--gold2)}\n\n/* drawers */\ndetails.drawer{border:1px solid var(--line2);border-radius:18px;background:rgba(255,255,255,.025);overflow:hidden}\ndetails.drawer summary{list-style:none;cursor:pointer;padding:13px 16px;display:flex;justify-content:space-between;align-items:center;font-weight:900;font-style:italic;letter-spacing:.04em;text-transform:uppercase;font-size:13px;color:var(--gold2)}\ndetails.drawer summary::-webkit-details-marker{display:none}\ndetails.drawer summary::after{content:\"▾\";transition:transform .2s}\ndetails.drawer[open] summary::after{transform:rotate(180deg)}\ndetails.drawer .drawer-body{padding:0 14px 14px}\n.ladder-strip{display:flex;gap:4px;align-items:flex-end}\n.ladder-strip i{flex:1;height:8px;border-radius:4px;background:rgba(255,255,255,.08);display:block}\n.ladder-strip i.safe{background:rgba(46,229,157,.3)}\n.ladder-strip i.done{background:rgba(246,196,69,.55)}\n.ladder-strip i.current{background:var(--gold);box-shadow:0 0 12px rgba(246,196,69,.7);height:12px}\n.strip-row{display:flex;align-items:center;gap:12px;padding:10px 14px;border:1px solid var(--line2);border-radius:18px;background:rgba(255,255,255,.025)}\n.strip-row .ladder-strip{flex:1}\n.strip-pts{font-weight:900;font-style:italic;color:var(--gold2);white-space:nowrap;font-size:15px}\n.board{width:100%;border-collapse:collapse;font-size:13px}\n.board th{color:var(--gold);font-size:10px;font-style:italic;letter-spacing:.08em;text-transform:uppercase;text-align:right;padding:6px 4px}\n.board td{padding:8px 4px;text-align:right;border-top:1px solid var(--line2)}\n.board th:first-child,.board td:first-child{text-align:left}\n.ladder{display:grid;gap:5px}\n.rung{display:flex;justify-content:space-between;padding:7px 12px;border-radius:12px;background:rgba(255,255,255,.03);color:var(--muted);font-size:14px}\n.rung span:first-child{font-style:italic;font-weight:800}\n.rung.safe{border:1px solid rgba(46,229,157,.35)}\n.rung.current{background:linear-gradient(90deg,rgba(246,196,69,.28),rgba(246,196,69,.05));color:var(--gold2)}\n.leave-link{background:none;border:0;color:var(--muted);font-size:13px;font-style:italic;text-decoration:underline;padding:8px;align-self:center}\n\n.overlay{position:fixed;inset:0;background:rgba(0,0,0,.75);backdrop-filter:blur(6px);display:grid;place-items:center;padding:16px;z-index:40}\n.overlay .card,.overlay .panel{width:min(460px,100%);max-height:92vh;overflow:auto;margin:0;background:var(--surface);border:1px solid var(--line);border-radius:24px;padding:18px}\n.panel{background:var(--surface);border:1px solid var(--line2);border-radius:22px;padding:16px}\n\n/* Host cue card */\n.cue{position:relative;border-radius:26px;padding:18px 18px 16px;background:linear-gradient(160deg,#1d1730,#0e0b18 70%);border:1px solid rgba(246,196,69,.4);box-shadow:0 0 0 1px rgba(255,45,120,.12),0 24px 60px rgba(0,0,0,.6);overflow:hidden}\n.cue::before{content:\"\";position:absolute;inset:0 0 auto 0;height:4px;background:linear-gradient(90deg,var(--gold),var(--mag))}\n.cue-head{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:10px}\n.cue-label{font-weight:900;font-style:italic;letter-spacing:.2em;font-size:12px;color:#231806;background:linear-gradient(180deg,#ffe08a,#e0a526);padding:5px 11px;border-radius:999px}\n.cue-badge{font-weight:900;font-style:italic;font-size:12px;letter-spacing:.08em;padding:5px 11px;border-radius:999px;text-transform:uppercase}\n.cue-badge.truth{background:rgba(46,229,157,.18);color:var(--emer);border:1px solid rgba(46,229,157,.5)}\n.cue-badge.bluff{background:rgba(255,45,120,.18);color:#ff7aa6;border:1px solid rgba(255,45,120,.5)}\n.cue-badge.neutral{background:rgba(255,255,255,.06);color:var(--muted);border:1px solid var(--line2)}\n.cue-pitch{font-size:15px;color:var(--gold2);font-style:italic;font-weight:700;margin-bottom:8px;line-height:1.35}\n.cue-line{font-size:20px;line-height:1.32;font-weight:700;color:#fff}\n.cue-action{margin-top:10px;font-size:15px;font-weight:800;font-style:italic;color:var(--gold2)}\n.cue-next{margin-top:12px;display:flex;align-items:center;justify-content:space-between;gap:10px}\n.cue-next button{border:1px solid var(--line);background:rgba(246,196,69,.1);color:var(--gold2);border-radius:999px;padding:9px 16px;font-weight:900;font-style:italic;font-size:13px;letter-spacing:.06em;text-transform:uppercase}\n.cue-next button:active{transform:scale(.96)}\n.cue-dots{display:flex;gap:5px}\n.cue-dots i{width:7px;height:7px;border-radius:50%;background:rgba(255,255,255,.15);display:block}\n.cue-dots i.on{background:var(--gold)}\n.glance{display:grid;grid-template-columns:1fr 1fr;gap:8px}\n.glance .g{border-radius:16px;padding:10px 12px;background:rgba(255,255,255,.035);border:1px solid var(--line2);min-width:0}\n.glance .g .k{font-size:10px;font-weight:900;font-style:italic;letter-spacing:.14em;text-transform:uppercase;color:var(--muted)}\n.glance .g .v{font-weight:800;font-size:15px;margin-top:2px;overflow-wrap:anywhere}\n.glance .g.full{grid-column:1/-1}\n.glance .votes{display:flex;flex-wrap:wrap;gap:6px;margin-top:6px}\n.glance .votes span{font-size:12px;font-weight:800;border-radius:999px;padding:4px 9px;border:1px solid var(--line2)}\n.glance .votes span.truth{color:var(--emer);border-color:rgba(46,229,157,.5)}\n.glance .votes span.bluff{color:var(--crim);border-color:rgba(255,77,94,.5)}\n.glance .votes span.waiting{color:var(--muted)}\n.host-q{font-size:19px;line-height:1.3;font-weight:700;color:#fff;margin-top:4px}\n.host-q-choices{display:grid;gap:6px;margin-top:10px}\n.host-q-choices .hc{display:flex;gap:10px;align-items:center;padding:9px 12px;border-radius:13px;background:rgba(255,255,255,.03);border:1px solid var(--line2);font-weight:700}\n.host-q-choices .hc b{font-style:italic;color:var(--gold2);width:18px}\n.host-q-choices .hc.correct{border-color:rgba(46,229,157,.6);background:rgba(46,229,157,.08)}\n.host-q-choices .hc.claimed{box-shadow:inset 0 0 0 1px var(--gold)}\n.host-q-choices .hc .tag{font-size:10px}\n\n/* ---------- Big Screen ---------- */\n.stage{min-height:100vh;padding:22px 40px 18px;display:flex;flex-direction:column;gap:16px}\n.stage-top{display:flex;justify-content:space-between;align-items:center;gap:16px}\n.stage-brand{display:flex;align-items:baseline;gap:14px}\n.stage-title{font-size:46px;font-weight:900;font-style:italic;letter-spacing:-.02em;color:var(--gold2);text-shadow:0 0 30px rgba(246,196,69,.4),3px 3px 0 rgba(255,45,120,.3);transform:skewX(-4deg)}\n.stage-meta{display:flex;gap:10px;align-items:center;flex-wrap:wrap;justify-content:flex-end}\n.stage-meta .pill{font-size:15px;padding:9px 16px}\n.stage-body{flex:1;display:flex;flex-direction:column;justify-content:center;gap:18px}\n.stage-lobby{display:grid;grid-template-columns:auto 1fr;gap:56px;align-items:center;flex:1}\n.stage-lobby .qr-frame{padding:16px;border-radius:28px}\n.stage-lobby .qr-frame img{width:min(56vh,540px);height:min(56vh,540px)}\n.stage-left{text-align:center;display:flex;flex-direction:column;align-items:center;gap:6px}\n.stage-code{font-size:clamp(72px,11vw,150px);letter-spacing:.14em;font-weight:900;font-style:italic;color:var(--gold2);line-height:1;text-shadow:0 0 40px rgba(246,196,69,.45),5px 5px 0 rgba(255,45,120,.3);padding-left:.14em}\n.stage-url{font-size:24px;color:var(--cream)}\n.stage-h{font-size:40px;text-align:center;color:#fff;font-style:italic;font-weight:900}\n.stage-seats{display:flex;gap:12px;justify-content:center;flex-wrap:wrap;margin:18px 0}\n.stage-seat{border:1px solid var(--line2);border-radius:999px;padding:10px 20px;font-size:20px;font-weight:900;font-style:italic;background:rgba(255,255,255,.04);color:var(--muted)}\n.stage-seat.filled{border-color:rgba(46,229,157,.6);color:var(--emer);background:rgba(46,229,157,.08)}\n.stage-players{display:flex;flex-wrap:wrap;gap:10px;justify-content:center}\n.stage-player{display:flex;gap:12px;align-items:center;padding:10px 18px;border-radius:999px;background:rgba(255,255,255,.04);border:1px solid var(--line2);font-size:22px;font-weight:800}\n.stage-player span{font-size:12px;font-weight:900;font-style:italic;letter-spacing:.12em;text-transform:uppercase;color:var(--muted)}\n.stage-player.host span{color:var(--gold2)}.stage-player.contestant span{color:#ffb3cf}.stage-player.guesser span{color:#d6ccff}\n.stage-player.lobby{opacity:.7}\n.stage-banner{text-align:center;font-size:clamp(24px,2.6vw,38px);font-weight:900;font-style:italic;letter-spacing:.02em;text-transform:uppercase;padding:14px 24px;border-radius:999px;background:rgba(246,196,69,.12);color:var(--gold2);border:1px solid var(--line)}\n.stage-banner.locked-banner{background:linear-gradient(90deg,rgba(255,45,120,.22),rgba(246,196,69,.22));animation:pulse 1.2s ease-in-out 2}\n@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.025)}}\n.stage-question{text-align:center;font-size:clamp(30px,3.8vw,56px);line-height:1.14;font-weight:800;font-style:normal;margin:0;color:#fff;letter-spacing:-.01em}\n.stage-choices{display:grid;grid-template-columns:1fr 1fr;gap:16px}\n.stage-choice{display:flex;gap:18px;align-items:center;min-height:100px;padding:18px 24px;border-radius:24px;border:2px solid var(--line2);background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.02));font-size:clamp(22px,2.4vw,34px);font-weight:800;transition:all .3s;box-shadow:0 14px 40px rgba(0,0,0,.35)}\n.stage-choice span.l{flex:0 0 56px;height:56px;border-radius:16px;display:grid;place-items:center;background:rgba(246,196,69,.14);color:var(--gold2);font-style:italic;font-weight:900}\n.stage-choice.picked{border-color:var(--gold);background:rgba(246,196,69,.18);box-shadow:0 0 0 4px rgba(246,196,69,.28),0 0 50px rgba(246,196,69,.25)}\n.stage-choice.picked span.l{background:var(--gold);color:#231806}\n.stage-choice.correct{border-color:var(--emer);background:rgba(46,229,157,.14);box-shadow:0 0 0 4px rgba(46,229,157,.25)}\n.stage-choice.dim{opacity:.42}\n.stage-critics{display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:12px}\n.stage-critics.critics-1{grid-template-columns:minmax(240px,380px);justify-content:center}\n.stage-critics.critics-2{grid-template-columns:repeat(2,minmax(200px,1fr))}\n.stage-critics.critics-3,.stage-critics.critics-5,.stage-critics.critics-6{grid-template-columns:repeat(3,minmax(170px,1fr))}\n.stage-critics.critics-4,.stage-critics.critics-7,.stage-critics.critics-8{grid-template-columns:repeat(4,minmax(160px,1fr))}\n.stage-critic{border-radius:20px;padding:16px;background:rgba(255,255,255,.035);border:2px solid var(--line2);min-height:96px;text-align:center;transition:all .4s}\n.stage-critic strong{display:block;font-size:22px;margin-bottom:6px}\n.stage-critic span{font-size:20px;font-weight:900;font-style:italic;letter-spacing:.06em;color:var(--muted)}\n.stage-critic.is-locked span{color:var(--gold2)}\n.stage-critic.truth{border-color:var(--emer);background:rgba(46,229,157,.12);animation:flip .5s}\n.stage-critic.truth span{color:var(--emer)}\n.stage-critic.bluff{border-color:var(--crim);background:rgba(255,77,94,.12);animation:flip .5s}\n.stage-critic.bluff span{color:var(--crim)}\n@keyframes flip{from{transform:rotateX(90deg);opacity:0}to{transform:rotateX(0);opacity:1}}\n.stage-tally{text-align:center;font-size:26px;font-weight:800;font-style:italic;color:var(--gold2);margin:0}\n.stage .stamp{font-size:clamp(56px,7vw,104px);border-width:7px;padding:10px 40px;border-radius:22px}\n.stage .stamp small{font-size:clamp(18px,2vw,28px)}\n.stage-reveal-answer{text-align:center;font-size:clamp(30px,3.6vw,52px);font-weight:900;color:#fff}\n.stage-reveal-answer b{color:var(--emer);font-style:italic}\n.stage-bottom{display:flex;align-items:center;gap:22px;padding:12px 18px;border-radius:20px;background:rgba(255,255,255,.03);border:1px solid var(--line2)}\n.stage-bottom .ladder-strip{flex:1;max-width:420px}\n.stage-bottom .ladder-strip i{height:10px}\n.stage-bottom .ladder-strip i.current{height:16px}\n.stage-leaders{display:flex;gap:10px;flex:2;flex-wrap:wrap;justify-content:flex-end}\n.stage-leaders .ld{display:flex;gap:8px;align-items:baseline;padding:6px 12px;border-radius:999px;background:rgba(255,255,255,.04);font-size:17px}\n.stage-leaders .ld b{font-style:italic;color:var(--gold2)}\n.stage-leaders .ld.top{border:1px solid var(--line)}\n.stage-scores{display:grid;grid-template-columns:1.5fr .8fr;gap:24px;margin-top:10px}\n.stage-scores h3{color:var(--gold2);margin-bottom:8px;font-size:24px}\n.stage-scores .board{font-size:19px}\n.stage-foot{text-align:center;margin:0}\n.stage-qr-mini{position:fixed;right:18px;bottom:18px;background:#fff7e6;padding:8px;border-radius:12px;z-index:10}\n.stage-qr-mini img{width:120px;height:120px;display:block}\n.stage-rules{display:inline-block;color:var(--gold2);font-size:18px;font-style:italic;font-weight:800;margin-top:8px;border:1px dashed var(--line);border-radius:999px;padding:8px 18px}\n.sound-toggle{cursor:pointer}\n.sound-toggle.muted{opacity:.7;color:var(--muted)}\n.audio-unlock{position:fixed;left:50%;bottom:22px;transform:translateX(-50%);background:linear-gradient(180deg,#ffe08a,#e0a526);color:#231806;font-weight:900;font-style:italic;padding:10px 22px;border-radius:999px;z-index:30;box-shadow:0 8px 30px rgba(0,0,0,.5);animation:pulse 1.6s ease-in-out infinite}\n@media (max-width:900px){.stage-lobby,.stage-scores,.stage-choices{grid-template-columns:1fr}.stage-title{font-size:36px}.stage{padding:16px}.stage-lobby{gap:24px}}\n@media (prefers-reduced-motion:reduce){.stamp{animation:none}}\n\n/* v3 fit fixes */\n.room-hero .qr-frame img{width:150px;height:150px}\n.room-hero .room-code{font-size:52px}\n.stamp-wrap{padding:16px 0 8px}\n.reveal-card .stamp,.card .stamp{font-size:36px}\n.glance .host-q{font-size:17px;font-weight:700;margin:4px 0 8px;line-height:1.3}\n.glance .host-q-choices{display:flex;flex-direction:column;gap:6px}\n.glance .hc{padding:8px 10px;font-size:15px}\n.stage{height:100vh;min-height:0;overflow:hidden;padding:16px 40px 12px;gap:12px}\n.stage-body{min-height:0}\n.stage-lobby .qr-frame img{width:min(40vh,420px);height:min(40vh,420px)}\n.stage-lobby{gap:48px}\n.stage-code{font-size:clamp(64px,9vw,120px)}\n.stage-reveal .stage-choice,.stage-body .stage-reveal .stage-choice{min-height:72px}\n.stage-body.reveal-mode .stage-choice{min-height:70px;padding:10px 22px;font-size:clamp(20px,2.1vw,30px)}\n.stage-body.reveal-mode .stage-choice span.l{flex-basis:46px;height:46px}\n.stage-body.reveal-mode .stage-critic{min-height:64px;padding:10px}\n.stage-body.reveal-mode section{gap:12px!important}\n.stage-body.reveal-mode .stamp{font-size:clamp(48px,5.6vw,84px)}\n.stage-body.reveal-mode .stamp-wrap{padding:10px 0 4px}\n.stage-scores .board td,.stage-scores .board th{padding-top:4px;padding-bottom:4px}\n\n/* keep the layout viewport from widening (rotated stamps) so the fixed dock stays on screen */\nhtml,body{overflow-x:clip;max-width:100%}\n.app{overflow-x:clip}\n.stamp-wrap{overflow:visible}\n.card .stamp{font-size:34px}\n.room-hero .qr-frame img{width:128px;height:128px}\n.stage-lobby .qr-frame img{width:min(36vh,380px);height:min(36vh,380px)}\n.stage-scores .board td,.stage-scores .board th{padding-top:2px;padding-bottom:2px;font-size:16px}\n.stage-scores .ladder-row,.stage-scores li{padding-top:2px;padding-bottom:2px}\n.stage-scores .rung{padding:3px 12px;font-size:15px}.stage-scores .ladder{gap:3px}.stage-scores{margin-top:4px}\n" + "</style></head><body><div id=\"root\"></div><script>" + "\n(function () {\n  \"use strict\";\n  var LETTERS = [\"A\", \"B\", \"C\", \"D\"];\n  var SESSION_KEY = \"hot-seat-local-session\";\n  var root = document.getElementById(\"root\");\n  var path = location.pathname;\n  var screenMatch = path.match(/^\\/screen\\/?([A-Za-z]{0,4})\\/?$/);\n  var joinMatch = path.match(/^\\/join\\/([A-Za-z]{4})\\/?$/);\n\n  function esc(s) {\n    return String(s == null ? \"\" : s).replace(/[&<>\"']/g, function (c) {\n      return { \"&\": \"&amp;\", \"<\": \"&lt;\", \">\": \"&gt;\", '\"': \"&quot;\", \"'\": \"&#39;\" }[c];\n    });\n  }\n  function pts(n) { return Number(n || 0).toLocaleString(\"en-US\"); }\n  function roleLabel(r) { return r === \"guesser\" ? \"Critic\" : r === \"lobby\" ? \"Lobby\" : r.charAt(0).toUpperCase() + r.slice(1); }\n  function accuracy(c, t) { return t ? Math.round((c / t) * 100) + \"%\" : \"—\"; }\n  function cleanCode(s) { return String(s || \"\").toUpperCase().replace(/[^A-Z]/g, \"\").slice(0, 4); }\n  function roomFromUrl() {\n    var p = new URLSearchParams(location.search);\n    if (p.get(\"room\")) return cleanCode(p.get(\"room\"));\n    if (joinMatch) return cleanCode(joinMatch[1]);\n    return \"\";\n  }\n  function loadSession() { try { var r = localStorage.getItem(SESSION_KEY); return r ? JSON.parse(r) : null; } catch (e) { return null; } }\n  function saveSession(s) { try { if (!s) localStorage.removeItem(SESSION_KEY); else localStorage.setItem(SESSION_KEY, JSON.stringify(s)); } catch (e) {} }\n\n  function api(url, init) {\n    init = init || {};\n    init.cache = \"no-store\";\n    if (init.body && typeof init.body !== \"string\") { init.body = JSON.stringify(init.body); init.headers = { \"content-type\": \"application/json\" }; }\n    return fetch(url, init).then(function (res) {\n      return res.json().catch(function () { return {}; }).then(function (data) {\n        if (!res.ok) { var err = new Error(data.error || \"Request failed\"); err.status = res.status; throw err; }\n        return data;\n      });\n    });\n  }\n\n  function qrImg(code, cls) {\n    return '<div class=\"qr-card ' + (cls || \"\") + '\"><div class=\"qr-frame\"><img alt=\"QR code to join room ' + esc(code) + '\" src=\"/api/qr?code=' + encodeURIComponent(code) + '\"></div></div>';\n  }\n\n  function choicesHtml(q, opts) {\n    opts = opts || {};\n    if (!q) return \"\";\n    return q.choices.map(function (c, i) {\n      var cls = \"choice\";\n      if (opts.claimed === i) cls += \" claimed\";\n      if (opts.correct === i) cls += \" correct\";\n      var tags = \"\";\n      if (opts.correct === i) tags += '<span class=\"tag\" style=\"color:var(--truth)\">correct</span>';\n      if (opts.claimed === i && opts.claimedLabel) tags += '<span class=\"tag\" style=\"color:var(--gold2)\">' + esc(opts.claimedLabel) + \"</span>\";\n      var inner = '<span class=\"ltr\">' + LETTERS[i] + \"</span><span>\" + esc(c) + \"</span>\" + tags;\n      if (opts.clickable) return '<button type=\"button\" class=\"' + cls + '\" data-act=\"answer\" data-i=\"' + i + '\"' + (opts.disabled ? \" disabled\" : \"\") + \">\" + inner + \"</button>\";\n      return '<div class=\"' + cls + '\">' + inner + \"</div>\";\n    }).join(\"\");\n  }\n\n  function leaderboardHtml(scores, title) {\n    return '<section class=\"panel\"><h3>' + esc(title || \"Leaderboard\") + '</h3><table class=\"board\"><thead><tr><th>Name</th><th>Hot Seat</th><th>Critic</th><th>Total</th><th>Accuracy</th></tr></thead><tbody>' +\n      scores.map(function (r) {\n        return \"<tr><td>\" + esc(r.name) + \"</td><td>\" + pts(r.hotSeatPoints) + \"</td><td>\" + pts(r.criticPoints) + \"</td><td><strong>\" + pts(r.totalPoints) + \"</strong></td><td>\" + accuracy(r.callsCorrect, r.callsTotal) + \"</td></tr>\";\n      }).join(\"\") + \"</tbody></table></section>\";\n  }\n\n  function ladderHtml(view, wrap) {\n    var rows = view.ladder.map(function (r, i) { return { r: r, i: i }; }).reverse().map(function (x) {\n      return '<div class=\"rung ' + (x.r.safeHaven ? \"safe\" : \"\") + \" \" + (x.i === view.currentRung ? \"current\" : \"\") + '\"><span>' + x.r.label + \" pts</span><span>\" + (x.r.safeHaven ? \"Safe Haven\" : \"\") + \"</span></div>\";\n    }).join(\"\");\n    return wrap === false ? '<div class=\"ladder\">' + rows + \"</div>\" : '<section class=\"panel\"><h3>Ladder</h3><div class=\"ladder\">' + rows + \"</div></section>\";\n  }\n\n\n  // ======================= BIG SCREEN AUDIO (Web Audio API, no files) =======================\n  var Sound = (function () {\n    var ctx = null, master = null, musicBus = null, sfxBus = null;\n    var muted = false;\n    try { muted = localStorage.getItem(\"hot-seat-muted\") === \"1\"; } catch (e) {}\n    var bed = \"none\"; // \"lobby\" | \"tension\" | \"none\"\n    var timer = null, nextTime = 0, step = 0, noiseBuf = null;\n    var unlocked = false, supported = true;\n    var listeners = [];\n\n    function notify() { listeners.forEach(function (f) { try { f(); } catch (e) {} }); }\n\n    function init() {\n      if (ctx || !supported) return;\n      var AC = window.AudioContext || window.webkitAudioContext;\n      if (!AC) { supported = false; return; }\n      try {\n        ctx = new AC();\n        master = ctx.createGain();\n        master.gain.value = muted ? 0 : 0.9;\n        var comp = ctx.createDynamicsCompressor ? ctx.createDynamicsCompressor() : null;\n        if (comp) { master.connect(comp); comp.connect(ctx.destination); } else master.connect(ctx.destination);\n        musicBus = ctx.createGain(); musicBus.gain.value = 1; musicBus.connect(master);\n        sfxBus = ctx.createGain(); sfxBus.gain.value = 1; sfxBus.connect(master);\n        noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 1, ctx.sampleRate);\n        var d = noiseBuf.getChannelData(0);\n        for (var i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;\n      } catch (e) { supported = false; ctx = null; }\n    }\n\n    function unlock() {\n      init();\n      if (!ctx) return;\n      if (ctx.state === \"suspended\" && ctx.resume) {\n        ctx.resume().then(function () { unlocked = ctx.state === \"running\"; notify(); startScheduler(); }).catch(function () {});\n      } else {\n        unlocked = ctx.state === \"running\";\n      }\n      startScheduler();\n      notify();\n    }\n\n    function ready() { return ctx && ctx.state === \"running\" && !muted; }\n\n    function midi(n) { return 440 * Math.pow(2, (n - 69) / 12); }\n\n    // Brass stab: detuned saws through a lowpass with a brassy envelope.\n    function brass(t, note, dur, vol, bus, opts) {\n      opts = opts || {};\n      var f = midi(note);\n      var g = ctx.createGain();\n      var lp = ctx.createBiquadFilter();\n      lp.type = \"lowpass\";\n      lp.Q.value = 2.5;\n      var peak = opts.bright || 3200;\n      lp.frequency.setValueAtTime(Math.max(200, f * 1.2), t);\n      lp.frequency.exponentialRampToValueAtTime(peak, t + 0.05);\n      lp.frequency.exponentialRampToValueAtTime(Math.max(300, f * 1.6), t + dur);\n      g.gain.setValueAtTime(0.0001, t);\n      g.gain.exponentialRampToValueAtTime(vol, t + 0.025);\n      g.gain.setValueAtTime(vol, t + Math.max(0.03, dur * 0.6));\n      g.gain.exponentialRampToValueAtTime(0.0001, t + dur + 0.08);\n      [-9, 0, 9].forEach(function (det, i) {\n        var o = ctx.createOscillator();\n        o.type = i === 1 ? \"sawtooth\" : \"square\";\n        o.frequency.value = f;\n        o.detune.value = det;\n        var og = ctx.createGain();\n        og.gain.value = i === 1 ? 0.6 : 0.22;\n        o.connect(og); og.connect(lp);\n        o.start(t); o.stop(t + dur + 0.12);\n      });\n      lp.connect(g); g.connect(bus || sfxBus);\n    }\n\n    function bass(t, note, dur, vol, bus) {\n      var o = ctx.createOscillator();\n      o.type = \"triangle\";\n      o.frequency.value = midi(note);\n      var o2 = ctx.createOscillator();\n      o2.type = \"sawtooth\";\n      o2.frequency.value = midi(note);\n      var lp = ctx.createBiquadFilter();\n      lp.type = \"lowpass\"; lp.frequency.value = 600;\n      var g = ctx.createGain();\n      g.gain.setValueAtTime(0.0001, t);\n      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);\n      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);\n      var og = ctx.createGain(); og.gain.value = 0.35;\n      o.connect(lp); o2.connect(og); og.connect(lp); lp.connect(g); g.connect(bus || musicBus);\n      o.start(t); o.stop(t + dur + 0.05); o2.start(t); o2.stop(t + dur + 0.05);\n    }\n\n    function noise(t, dur, vol, type, freq, bus) {\n      var src = ctx.createBufferSource();\n      src.buffer = noiseBuf;\n      var flt = ctx.createBiquadFilter();\n      flt.type = type; flt.frequency.value = freq;\n      var g = ctx.createGain();\n      g.gain.setValueAtTime(vol, t);\n      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);\n      src.connect(flt); flt.connect(g); g.connect(bus || sfxBus);\n      src.start(t); src.stop(t + dur + 0.02);\n    }\n\n    function kick(t, vol) {\n      var o = ctx.createOscillator();\n      o.type = \"sine\";\n      o.frequency.setValueAtTime(150, t);\n      o.frequency.exponentialRampToValueAtTime(45, t + 0.12);\n      var g = ctx.createGain();\n      g.gain.setValueAtTime(vol, t);\n      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);\n      o.connect(g); g.connect(musicBus);\n      o.start(t); o.stop(t + 0.25);\n    }\n\n    function tone(t, note, dur, vol, type, bus) {\n      var o = ctx.createOscillator();\n      o.type = type || \"sine\";\n      o.frequency.value = midi(note);\n      var g = ctx.createGain();\n      g.gain.setValueAtTime(0.0001, t);\n      g.gain.exponentialRampToValueAtTime(vol, t + 0.01);\n      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);\n      o.connect(g); g.connect(bus || sfxBus);\n      o.start(t); o.stop(t + dur + 0.05);\n    }\n\n    function sweep(t, dur, vol, from, to) {\n      var src = ctx.createBufferSource();\n      src.buffer = noiseBuf;\n      src.loop = true;\n      var flt = ctx.createBiquadFilter();\n      flt.type = \"bandpass\"; flt.Q.value = 1.2;\n      flt.frequency.setValueAtTime(from, t);\n      flt.frequency.exponentialRampToValueAtTime(to, t + dur);\n      var g = ctx.createGain();\n      g.gain.setValueAtTime(0.0001, t);\n      g.gain.exponentialRampToValueAtTime(vol, t + dur * 0.7);\n      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);\n      src.connect(flt); flt.connect(g); g.connect(sfxBus);\n      src.start(t); src.stop(t + dur + 0.05);\n    }\n\n    // ---- Music beds ----\n    // Lobby: 132 BPM funky minor groove, 16th-note steps, 2 bars (32 steps)\n    var LOBBY_BPM = 132;\n    var bassLine = [45, 0, 45, 48, 0, 45, 0, 52, 51, 0, 48, 0, 45, 0, 43, 44,\n                    41, 0, 41, 45, 0, 41, 0, 48, 47, 0, 44, 0, 40, 0, 43, 44];\n    var brassHits = { 0: [57, 60, 64], 6: [57, 60, 64], 10: [59, 62, 65], 16: [53, 57, 60], 22: [56, 59, 62], 27: [55, 59, 62] };\n    function lobbyStep(s, t) {\n      var e16 = 60 / LOBBY_BPM / 4;\n      var b = bassLine[s];\n      if (b) bass(t, b, e16 * 1.6, 0.32);\n      if (s % 4 === 0) kick(t, 0.55);\n      if (s % 8 === 4) { noise(t, 0.14, 0.28, \"bandpass\", 1800, musicBus); }\n      noise(t, s % 2 ? 0.03 : 0.045, s % 2 ? 0.05 : 0.08, \"highpass\", 7000, musicBus);\n      var hit = brassHits[s];\n      if (hit) hit.forEach(function (n) { brass(t, n, e16 * (s % 16 === 0 ? 3 : 1.6), 0.07, musicBus, { bright: 2800 }); });\n    }\n    // Tension: 92 BPM sneaky minor bass + ticking clock pulse\n    var TENSION_BPM = 92;\n    var tensionBass = [40, 0, 0, 43, 0, 0, 46, 0, 45, 0, 0, 41, 0, 43, 0, 0];\n    function tensionStep(s, t) {\n      var e8 = 60 / TENSION_BPM / 2;\n      var b = tensionBass[s];\n      if (b) bass(t, b, e8 * 1.4, 0.2);\n      // tick / tock\n      noise(t, 0.025, s % 2 ? 0.05 : 0.08, \"bandpass\", s % 2 ? 3200 : 2400, musicBus);\n      if (s % 8 === 0) tone(t, 64, e8 * 3, 0.025, \"sine\", musicBus), tone(t, 70, e8 * 3, 0.02, \"sine\", musicBus);\n    }\n\n    function startScheduler() {\n      if (!ctx || timer) return;\n      nextTime = ctx.currentTime + 0.05;\n      timer = setInterval(schedule, 40);\n    }\n    function schedule() {\n      if (!ctx) return;\n      if (bed === \"none\" || muted) { nextTime = ctx.currentTime + 0.05; return; }\n      var stepDur = bed === \"lobby\" ? 60 / LOBBY_BPM / 4 : 60 / TENSION_BPM / 2;\n      if (nextTime < ctx.currentTime) nextTime = ctx.currentTime + 0.02;\n      while (nextTime < ctx.currentTime + 0.18) {\n        try { if (bed === \"lobby\") lobbyStep(step % 32, nextTime); else tensionStep(step % 16, nextTime); } catch (e) {}\n        nextTime += stepDur;\n        step++;\n      }\n    }\n\n    function setBed(next) {\n      if (bed === next) return;\n      bed = next;\n      step = 0;\n      if (ctx) nextTime = ctx.currentTime + 0.05;\n      if (musicBus && ctx) {\n        musicBus.gain.cancelScheduledValues(ctx.currentTime);\n        musicBus.gain.setTargetAtTime(next === \"tension\" ? 0.7 : 1, ctx.currentTime, 0.2);\n      }\n      startScheduler();\n    }\n\n    // ---- Sound effects ----\n    var sfx = {\n      join: function (t) { tone(t, 79, 0.18, 0.18, \"triangle\"); tone(t + 0.09, 84, 0.28, 0.18, \"triangle\"); tone(t + 0.18, 88, 0.35, 0.14, \"sine\"); },\n      question: function (t) {\n        [0, 0.12, 0.24].forEach(function (d, i) { [60, 64, 67].forEach(function (n) { brass(t + d, n + (i === 2 ? 5 : 0), i === 2 ? 0.55 : 0.1, 0.11); }); });\n        noise(t + 0.24, 0.5, 0.12, \"highpass\", 5000);\n      },\n      lockin: function (t) {\n        kick2(t, 0.9);\n        [57, 60, 64, 68].forEach(function (n, i) { tone(t + 0.15 + i * 0.07, n, 0.9, 0.09, \"sawtooth\"); });\n        sweep(t + 0.1, 0.9, 0.08, 400, 3000);\n      },\n      critic: function (t) { tone(t, 88, 0.08, 0.16, \"square\"); tone(t + 0.05, 93, 0.12, 0.12, \"square\"); },\n      flip: function (t) {\n        sweep(t, 0.55, 0.22, 300, 5000);\n        [62, 66, 69].forEach(function (n) { brass(t + 0.5, n, 0.6, 0.14); });\n        noise(t + 0.5, 0.4, 0.15, \"highpass\", 4000);\n      },\n      truth: function (t) {\n        var seq = [[60, 0], [64, 0.12], [67, 0.24], [72, 0.36]];\n        seq.forEach(function (x) { [0, 4, 7].forEach(function (iv) { brass(t + x[1], x[0] + iv - (iv === 0 ? 0 : 12), 0.14, 0.1); }); });\n        [72, 76, 79, 84].forEach(function (n) { brass(t + 0.52, n, 1.1, 0.1, sfxBus, { bright: 4200 }); });\n        noise(t + 0.52, 0.8, 0.1, \"highpass\", 5000);\n      },\n      survived: function (t) {\n        // cheeky sneaky: chromatic slide up, playful stabs\n        [60, 61, 62, 63, 64].forEach(function (n, i) { brass(t + i * 0.08, n, 0.08, 0.09); });\n        [[64, 67, 70], [65, 69, 72]].forEach(function (ch, i) { ch.forEach(function (n) { brass(t + 0.5 + i * 0.22, n, 0.18, 0.1); }); });\n        [76, 72, 77].forEach(function (n, i) { tone(t + 0.95 + i * 0.1, n, 0.25, 0.1, \"triangle\"); });\n      },\n      caught: function (t) {\n        // descending \"womp womp womp womp\"\n        [[58, 0], [56, 0.45], [54, 0.9], [51, 1.35]].forEach(function (x) {\n          var o = ctx.createOscillator();\n          o.type = \"sawtooth\";\n          o.frequency.setValueAtTime(midi(x[0]), t + x[1]);\n          o.frequency.linearRampToValueAtTime(midi(x[0] - 1), t + x[1] + 0.4);\n          var lp = ctx.createBiquadFilter(); lp.type = \"lowpass\"; lp.frequency.value = 1400;\n          var g = ctx.createGain();\n          g.gain.setValueAtTime(0.0001, t + x[1]);\n          g.gain.exponentialRampToValueAtTime(0.22, t + x[1] + 0.04);\n          g.gain.exponentialRampToValueAtTime(0.0001, t + x[1] + 0.42);\n          o.connect(lp); lp.connect(g); g.connect(sfxBus);\n          o.start(t + x[1]); o.stop(t + x[1] + 0.45);\n        });\n        noise(t, 0.6, 0.12, \"lowpass\", 500);\n      },\n      bank: function (t) {\n        [72, 76, 79, 84, 88].forEach(function (n, i) { tone(t + i * 0.09, n, 0.6, 0.14, \"triangle\"); tone(t + i * 0.09, n + 12, 0.4, 0.04, \"sine\"); });\n        [60, 64, 67, 72].forEach(function (n) { brass(t + 0.5, n, 0.9, 0.08); });\n      },\n    };\n    function kick2(t, vol) {\n      var o = ctx.createOscillator();\n      o.type = \"sine\";\n      o.frequency.setValueAtTime(120, t);\n      o.frequency.exponentialRampToValueAtTime(32, t + 0.35);\n      var g = ctx.createGain();\n      g.gain.setValueAtTime(vol, t);\n      g.gain.exponentialRampToValueAtTime(0.0001, t + 0.6);\n      o.connect(g); g.connect(sfxBus);\n      o.start(t); o.stop(t + 0.65);\n    }\n\n    function play(name) {\n      if (!ready() || !sfx[name]) return false;\n      try { sfx[name](ctx.currentTime + 0.02); window.__hsSfx = (window.__hsSfx || []).concat([name]); return true; } catch (e) { return false; }\n    }\n\n    function setMuted(m) {\n      muted = m;\n      try { localStorage.setItem(\"hot-seat-muted\", m ? \"1\" : \"0\"); } catch (e) {}\n      if (master && ctx) master.gain.setTargetAtTime(m ? 0 : 0.9, ctx.currentTime, 0.05);\n      if (!m) unlock();\n      notify();\n    }\n\n    return {\n      unlock: unlock,\n      play: play,\n      setBed: setBed,\n      toggle: function () { setMuted(!muted); },\n      isMuted: function () { return muted; },\n      needsUnlock: function () { return supported && (!ctx || ctx.state !== \"running\"); },\n      isSupported: function () { return supported; },\n      onChange: function (f) { listeners.push(f); },\n      bed: function () { return bed; },\n      state: function () { return ctx ? ctx.state : \"none\"; },\n    };\n  })();\n\n  // ======================= BIG SCREEN =======================\n  if (screenMatch) {\n    var stageCode = cleanCode(screenMatch[1]);\n    var stage = { view: null, error: \"\", showQr: false, miniQr: false };\n    var lastStageHtml = null;\n    if (stageCode.length !== 4) {\n      root.innerHTML = '<main class=\"stage\"><p class=\"brand\">Hot Seat Big Screen</p><h1>HOT SEAT</h1><p class=\"note\">Opening the stage…</p></main>';\n      api(\"/api/rooms\", { method: \"POST\", body: { screen: true } }).then(function (d) {\n        history.replaceState({}, \"\", \"/screen/\" + d.code);\n        stageCode = d.code;\n        startStage();\n      }).catch(function (e) { stage.error = e.message; renderStage(); });\n    } else {\n      startStage();\n    }\n\n    function startStage() {\n      var tick = function () {\n        api(\"/api/rooms/\" + stageCode + \"/screen\").then(function (v) { stage.view = v; stage.error = \"\"; renderStage(); })\n          .catch(function (e) { stage.error = e.message; renderStage(); });\n      };\n      tick();\n      setInterval(tick, 500);\n    }\n\n    document.addEventListener(\"pointerdown\", function () { Sound.unlock(); }, true);\n    document.addEventListener(\"keydown\", function () { Sound.unlock(); }, true);\n    Sound.onChange(function () { renderStage(); });\n    root.addEventListener(\"click\", function (ev) {\n      Sound.unlock();\n      var b = ev.target.closest(\"[data-stage]\");\n      if (!b) return;\n      var a = b.getAttribute(\"data-stage\");\n      if (a === \"sound\") { Sound.toggle(); renderStage(); return; }\n      if (a === \"qr\") stage.showQr = true;\n      if (a === \"close\") stage.showQr = false;\n      if (a === \"mini\") stage.miniQr = !stage.miniQr;\n      renderStage();\n    });\n\n    var audioPrev = null;\n    function trackAudio(v) {\n      var snap = {\n        phase: v.phase,\n        round: v.roundNumber,\n        players: v.players.length,\n        roles: v.players.map(function (p) { return p.id + \":\" + p.role; }).sort().join(\"|\"),\n        locked: v.votesLocked,\n        flipped: Boolean(v.votesRevealed),\n        revealed: Boolean(v.reveal),\n        note: v.hostNote || \"\",\n      };\n      var p = audioPrev;\n      audioPrev = snap;\n      if (v.phase === \"lobby\" || v.phase === \"run_over\") Sound.setBed(\"lobby\");\n      else if (v.phase === \"explaining\" || v.phase === \"voting\") Sound.setBed(\"tension\");\n      else Sound.setBed(\"none\");\n      if (!p) return;\n      if (snap.players > p.players || (snap.roles !== p.roles && snap.players === p.players)) Sound.play(\"join\");\n      if (snap.phase === \"answering\" && (p.phase !== \"answering\" || snap.round !== p.round)) Sound.play(\"question\");\n      if ((snap.phase === \"explaining\" || snap.phase === \"voting\") && p.phase === \"answering\") Sound.play(\"lockin\");\n      if (snap.locked > p.locked && snap.round === p.round && !snap.flipped) Sound.play(\"critic\");\n      if (snap.flipped && !p.flipped && !snap.revealed && snap.round === p.round) Sound.play(\"flip\");\n      if (snap.revealed && (!p.revealed || snap.round !== p.round)) {\n        var r = v.reveal;\n        Sound.play(r.caught ? \"caught\" : r.toldTruth ? \"truth\" : \"survived\");\n      }\n      if (snap.phase === \"run_over\" && p.phase !== \"run_over\" && /walked away/i.test(snap.note)) Sound.play(\"bank\");\n    }\n\n    function renderStage() {\n      var v = stage.view;\n      if (v) { try { trackAudio(v); } catch (e) {} }\n      if (!v) {\n        root.innerHTML = '<main class=\"stage\"><div class=\"stage-brand\"><div class=\"stage-title\">HOT SEAT</div></div>' + (stage.error ? '<p class=\"error\">' + esc(stage.error) + \"</p>\" : '<p class=\"note\">Opening the stage…</p>') + \"</main>\";\n        lastStageHtml = null;\n        return;\n      }\n      var nextRung = v.ladder[Math.max(v.currentRung + 1, 0)] || v.ladder[0];\n      var inPlay = v.phase !== \"lobby\" && v.phase !== \"run_over\";\n      var html = '<main class=\"stage\"><header class=\"stage-top\"><div class=\"stage-brand\"><div class=\"stage-title\">HOT SEAT</div><span class=\"eyebrow\">Big Screen</span></div><div class=\"stage-meta\">' +\n        '<span class=\"pill\">Room ' + esc(v.code) + \"</span>\" +\n        (inPlay ? '<span class=\"pill\">' + esc(nextRung.label) + \" pts</span>\" + (nextRung.safeHaven ? '<span class=\"pill\" style=\"color:var(--emer)\">Safe Haven</span>' : \"\") : \"\") +\n        '<button class=\"pill\" type=\"button\" data-stage=\"qr\">Join / QR</button>' +\n        (Sound.isSupported() ? '<button class=\"pill sound-toggle ' + (Sound.isMuted() ? \"muted\" : \"\") + '\" type=\"button\" data-stage=\"sound\">' + (Sound.isMuted() ? \"🔇 Sound Off\" : \"🔊 Sound On\") + \"</button>\" : \"\") + \"</div></header>\";\n      if (Sound.isSupported() && !Sound.isMuted() && Sound.needsUnlock()) html += '<div class=\"audio-unlock\">🎺 Click anywhere to enable Game Show Audio</div>';\n      if (stage.error) html += '<p class=\"error\">' + esc(stage.error) + \"</p>\";\n      html += '<div class=\"stage-body' + (v.reveal && inPlay ? \" reveal-mode\" : \"\") + '\">';\n      if (v.phase === \"lobby\" || v.phase === \"run_over\") html += stageLobby(v);\n      else if (v.phase === \"answering\") html += stageQuestion(v, nextRung);\n      else if (v.phase === \"explaining\" || v.phase === \"voting\") html += stageLocked(v);\n      if (v.reveal && inPlay) html += stageReveal(v);\n      if (v.phase === \"decision\") html += '<div class=\"stage-banner\">' + esc(v.contestantName || \"Contestant\") + \" is choosing Keep Going or Bank &amp; Walk Away · \" + pts(v.runPoints) + \" pts</div>\";\n      html += \"</div>\";\n      if (inPlay) html += stageBottom(v, nextRung);\n      if (inPlay && stage.miniQr) html += '<div class=\"stage-qr-mini\"><img alt=\"QR\" src=\"/api/qr?code=' + esc(v.code) + '\"></div>';\n      if (stage.showQr) {\n        html += '<div class=\"overlay\" data-stage=\"close\"><div class=\"panel\" onclick=\"event.stopPropagation()\"><h3 style=\"text-align:center;margin-bottom:12px\">Scan to join</h3>' +\n          qrImg(v.code, \"qr-big\") + '<p class=\"qr-code\">' + esc(v.code) + '</p><p class=\"qr-url\">' + esc(v.joinUrl) + '</p><div class=\"gap\"></div><button class=\"btn btn-gold\" type=\"button\" data-stage=\"close\">Close</button></div></div>';\n      }\n      if (inPlay) html += '<p class=\"tiny stage-foot\"><a href=\"#\" data-stage=\"mini\" style=\"color:var(--gold)\">' + (stage.miniQr ? \"Hide\" : \"Show\") + \" join QR</a></p>\";\n      html += \"</main>\";\n      if (lastStageHtml !== html) { root.innerHTML = html; lastStageHtml = html; }\n    }\n\n    function ladderStrip(v) {\n      return '<div class=\"ladder-strip\">' + v.ladder.map(function (r, i) {\n        var cls = i === v.currentRung ? \"current\" : i < v.currentRung ? \"done\" : r.safeHaven ? \"safe\" : \"\";\n        return '<i class=\"' + cls + '\" title=\"' + r.label + ' pts\"></i>';\n      }).join(\"\") + \"</div>\";\n    }\n\n    function stageBottom(v, nextRung) {\n      var leaders = v.scores.slice(0, 5);\n      return '<div class=\"stage-bottom\"><span class=\"strip-pts\">Playing for ' + esc(nextRung.label) + \" pts\" + (nextRung.safeHaven ? \" · Safe Haven\" : \"\") + \"</span>\" + ladderStrip(v) +\n        '<div class=\"stage-leaders\">' + leaders.map(function (r, i) {\n          return '<span class=\"ld ' + (i === 0 && r.totalPoints > 0 ? \"top\" : \"\") + '\">' + esc(r.name) + \" <b>\" + pts(r.totalPoints) + \"</b></span>\";\n        }).join(\"\") + \"</div></div>\";\n    }\n\n    function stageLobby(v) {\n      var s = v.seats;\n      var html = '<section class=\"stage-lobby\"><div class=\"stage-left\">' + qrImg(v.code) +\n        '<div class=\"stage-code\">' + esc(v.code) + '</div><div class=\"stage-url\">Join at <strong>' + esc(v.lanUrl) + \"</strong></div>\" +\n        '<p class=\"note\" style=\"font-size:18px\">Scan with your phone camera, type your name, and pick your seat.</p>' +\n        '<span class=\"stage-rules\">Bluff rule: 1+ Truth vote survives · only a unanimous Bluff catches a liar</span></div><div style=\"text-align:center\">';\n      if (v.phase === \"run_over\") {\n        html += '<div class=\"eyebrow\" style=\"text-align:center;margin-bottom:8px\">Run over</div><div class=\"stage-banner\">' + esc(v.hostNote) + \"</div>\";\n      } else html += '<div class=\"stage-h\">Pick your seats on your phones</div>';\n      html += '<div class=\"stage-seats\"><div class=\"stage-seat ' + (s.host ? \"filled\" : \"\") + '\">Host ' + s.host + '/1</div><div class=\"stage-seat ' + (s.contestant ? \"filled\" : \"\") + '\">Contestant ' + s.contestant + '/1</div><div class=\"stage-seat ' + (s.guesser ? \"filled\" : \"\") + '\">Critics ' + s.guesser + \" (1–8)</div></div>\";\n      html += '<div class=\"stage-players\">' + (v.players.length ? v.players.map(function (p) {\n        return '<div class=\"stage-player ' + p.role + '\"><strong>' + esc(p.name) + \"</strong><span>\" + esc(roleLabel(p.role)) + \"</span></div>\";\n      }).join(\"\") : '<p class=\"note\" style=\"font-size:20px\">Waiting for players to join…</p>') + \"</div>\";\n      if (v.phase === \"run_over\") html += '<div style=\"margin-top:18px\">' + stageScores(v, false) + \"</div>\";\n      else if (v.canStart) html += '<p class=\"stage-tally\" style=\"margin-top:20px\">Seats are set. Waiting for the Host to start.</p>';\n      return html + \"</div></section>\";\n    }\n\n    function stageChoices(v, mode) {\n      if (!v.question) return \"\";\n      var r = v.reveal;\n      return '<div class=\"stage-choices\">' + v.question.choices.map(function (c, i) {\n        var cls = \"stage-choice\", tag = \"\";\n        if (mode === \"locked\") {\n          var picked = v.claimedIndex === i;\n          cls += picked ? \" picked\" : \" dim\";\n          if (picked) tag = '<span class=\"tag\" style=\"margin-left:auto;font-size:15px;color:var(--gold2)\">' + esc(v.contestantName || \"Contestant\") + \" picked</span>\";\n        } else if (mode === \"reveal\" && r) {\n          if (i === r.correctIndex) { cls += \" correct\"; tag = '<span class=\"tag\" style=\"margin-left:auto;font-size:15px;color:var(--emer)\">Correct</span>'; }\n          else if (i === r.claimedIndex) { cls += \" picked\"; tag = '<span class=\"tag\" style=\"margin-left:auto;font-size:15px;color:var(--gold2)\">' + esc(v.contestantName || \"Contestant\") + \" picked</span>\"; }\n          else cls += \" dim\";\n        }\n        return '<div class=\"' + cls + '\"><span class=\"l\">' + LETTERS[i] + \"</span>\" + esc(c) + tag + \"</div>\";\n      }).join(\"\") + \"</div>\";\n    }\n\n    function stageQuestion(v, nextRung) {\n      return '<section style=\"display:flex;flex-direction:column;gap:20px\"><div class=\"stage-banner\">' + esc(v.contestantName || \"Contestant\") + \" is in the Hot Seat · \" + esc(nextRung.label) + \" pts\" + (nextRung.safeHaven ? \" · Safe Haven\" : \"\") + \" · \" + esc(v.question ? v.question.tier : \"\") + (v.question && v.question.custom ? \" · custom\" : \"\") + \"</div>\" +\n        '<h2 class=\"stage-question\">' + esc(v.question ? v.question.prompt : \"\") + \"</h2>\" + stageChoices(v, \"question\") +\n        '<p class=\"stage-tally\">Waiting for ' + esc(v.contestantName || \"the Contestant\") + \" to lock in an answer…</p></section>\";\n    }\n\n    function stageLocked(v) {\n      var banner = v.phase === \"voting\" ? (v.votesRevealed ? \"CRITIC VOTES ARE IN\" : \"CRITICS ARE VOTING\") : \"ANSWER LOCKED IN!\";\n      var html = '<section style=\"display:flex;flex-direction:column;gap:18px\"><div class=\"stage-banner locked-banner\">' + banner + \"</div>\" +\n        '<h2 class=\"stage-question\">' + esc(v.question ? v.question.prompt : \"\") + \"</h2>\" + stageChoices(v, \"locked\");\n      html += '<div class=\"stage-critics critics-' + Math.min(Math.max(v.criticCards.length, 1), 8) + '\">' + v.criticCards.map(function (c) {\n        return '<div class=\"stage-critic ' + (c.vote || \"\") + (c.locked ? \" is-locked\" : \"\") + '\"><strong>' + esc(c.name) + \"</strong><span>\" + (c.vote ? c.vote.toUpperCase() + \"!\" : c.locked ? \"Locked In ✓\" : \"Waiting…\") + \"</span></div>\";\n      }).join(\"\") + \"</div>\";\n      if (v.votesRevealed) {\n        var t = v.criticCards.filter(function (c) { return c.vote === \"truth\"; }).length;\n        var b = v.criticCards.filter(function (c) { return c.vote === \"bluff\"; }).length;\n        html += '<p class=\"stage-tally\">Truth ' + t + \" · Bluff \" + b + \" · Waiting for the Host to reveal the answer</p>\";\n      } else {\n        html += '<p class=\"note\" style=\"font-size:20px\">' + v.votesLocked + \" of \" + v.criticCards.length + \" Critics locked in.\" + (v.phase === \"explaining\" ? \" \" + esc(v.contestantName || \"The Contestant\") + \" is explaining…\" : \"\") + \"</p>\";\n      }\n      return html + \"</section>\";\n    }\n\n    function stampHtml(r) {\n      if (r.toldTruth) return '<div class=\"stamp truth\">Truth!<small>Climbed</small></div>';\n      if (r.caught) return '<div class=\"stamp caught\">Caught!<small>Bluff · Unanimous</small></div>';\n      return '<div class=\"stamp survived\">Survived!<small>Bluff · Climbed</small></div>';\n    }\n\n    function stageReveal(v) {\n      var r = v.reveal;\n      var html = '<section style=\"display:flex;flex-direction:column;gap:18px\"><div class=\"stamp-wrap\">' + stampHtml(r) + \"</div>\" +\n        '<div class=\"stage-reveal-answer\">Correct answer: <b>' + esc(r.correctAnswer) + \"</b></div>\" +\n        '<p class=\"note\" style=\"font-size:22px\">' + esc(v.contestantName || \"Contestant\") + \" picked \" + LETTERS[r.claimedIndex] + \". \" + esc(r.claimedAnswer) +\n        (!r.toldTruth ? \" · \" + r.truthVotes + \" of \" + r.votes.length + \" Critics voted Truth · \" + (r.caught ? \"Unanimous Bluff: caught!\" : \"1+ Truth vote survives!\") : \"\") + \"</p>\" +\n        stageChoices(v, \"reveal\") +\n        '<div class=\"stage-critics critics-' + Math.min(Math.max(r.votes.length, 1), 8) + '\">' + r.votes.map(function (x) {\n          return '<div class=\"stage-critic ' + x.vote + '\"><strong>' + esc(x.name) + \"</strong><span>\" + x.vote.toUpperCase() + \"! · \" + (x.accurate ? \"+500 pts\" : \"miss\") + \"</span></div>\";\n        }).join(\"\") + \"</div>\";\n      if (r.climbed) html += '<p class=\"stage-tally\">Ladder: ' + pts(v.runPoints) + \" pts</p>\";\n      return html + \"</section>\";\n    }\n\n    function stageScores(v, compact) {\n      return '<section class=\"stage-scores ' + (compact ? \"compact\" : \"\") + '\"><div><h3>Leaderboard</h3><table class=\"board\"><thead><tr><th>Name</th><th>Hot Seat</th><th>Critic</th><th>Total</th><th>Accuracy</th></tr></thead><tbody>' +\n        v.scores.map(function (r) { return \"<tr><td>\" + esc(r.name) + \"</td><td>\" + pts(r.hotSeatPoints) + \"</td><td>\" + pts(r.criticPoints) + \"</td><td><strong>\" + pts(r.totalPoints) + \"</strong></td><td>\" + accuracy(r.callsCorrect, r.callsTotal) + \"</td></tr>\"; }).join(\"\") +\n        \"</tbody></table></div><div><h3>Ladder</h3>\" + ladderHtml(v, false) + \"</div></section>\";\n    }\n    return;\n  }\n\n  // ======================= PHONE / HOME =======================\n  var S = {\n    name: \"\", code: roomFromUrl(), session: null, view: null, error: \"\", busy: false,\n    showQr: false, customOpen: false, joinOpen: false,\n    custom: { prompt: \"\", choices: [\"\", \"\", \"\", \"\"], correct: 0, tier: \"medium\" },\n    focus: null,\n    open: {},\n    cueKey: \"\",\n    cueIdx: 0,\n  };\n  var prefill = S.code;\n  if (prefill || joinMatch) S.joinOpen = true;\n  var existing = loadSession();\n  if (existing && (!prefill || existing.code === prefill)) { S.session = existing; S.name = existing.name; S.code = existing.code; }\n\n  var pollTimer = null;\n  function startPolling() {\n    if (pollTimer) clearInterval(pollTimer);\n    pollTimer = setInterval(refresh, 600);\n    refresh();\n  }\n  function refresh() {\n    if (!S.session) return;\n    var sess = S.session;\n    api(\"/api/rooms/\" + sess.code + \"?playerId=\" + encodeURIComponent(sess.playerId) + \"&token=\" + encodeURIComponent(sess.token)).then(function (v) {\n      if (S.session !== sess) return;\n      S.view = v;\n      if (S.error === \"Reconnecting…\") S.error = \"\";\n      render();\n    }).catch(function (e) {\n      if (S.session !== sess) return;\n      if (e.status === 401 || e.status === 404) {\n        saveSession(null); S.session = null; S.view = null; S.error = e.message; S.joinOpen = true;\n      } else S.error = \"Reconnecting…\";\n      render();\n    });\n  }\n  if (S.session) startPolling();\n\n  function act(type, extra) {\n    if (!S.session) return Promise.resolve();\n    S.busy = true; S.error = \"\"; render(true);\n    var body = Object.assign({ playerId: S.session.playerId, token: S.session.token, type: type }, extra || {});\n    return api(\"/api/rooms/\" + S.session.code + \"/action\", { method: \"POST\", body: body }).then(function (v) {\n      if (type === \"leave\") { leave(); return; }\n      S.view = v;\n    }).catch(function (e) { S.error = e.message; }).then(function () { S.busy = false; render(true); });\n  }\n\n  function leave() {\n    saveSession(null);\n    if (pollTimer) clearInterval(pollTimer);\n    S.session = null; S.view = null; S.code = \"\"; S.joinOpen = false; S.showQr = false;\n    history.replaceState({}, \"\", \"/\");\n    render(true);\n  }\n\n  function enterRoom(d, name) {\n    var next = { code: d.code, playerId: d.playerId, token: d.token, name: name || d.view.you.name };\n    saveSession(next);\n    S.session = next; S.view = d.view; S.code = d.code;\n    history.replaceState({}, \"\", \"/?room=\" + d.code);\n    startPolling();\n  }\n\n  root.addEventListener(\"click\", function (ev) {\n    var b = ev.target.closest(\"[data-act]\");\n    if (ev.target.classList && ev.target.classList.contains(\"overlay\")) { S.showQr = false; S.customOpen = false; render(true); return; }\n    if (!b) return;\n    var a = b.getAttribute(\"data-act\");\n    if (a === \"bigscreen\") {\n      S.busy = true; render(true);\n      api(\"/api/rooms\", { method: \"POST\", body: { screen: true } }).then(function (d) { location.href = \"/screen/\" + d.code; })\n        .catch(function (e) { S.error = e.message; S.busy = false; render(true); });\n    } else if (a === \"joinopen\") { S.joinOpen = true; render(true); }\n    else if (a === \"role\") act(\"claimRole\", { role: b.getAttribute(\"data-role\") });\n    else if (a === \"start\") act(\"startGame\");\n    else if (a === \"next\") act(\"startQuestion\");\n    else if (a === \"answer\") act(\"submitAnswer\", { choiceIndex: Number(b.getAttribute(\"data-i\")) });\n    else if (a === \"openvoting\") act(\"openVoting\");\n    else if (a === \"vote\") act(\"submitVote\", { vote: b.getAttribute(\"data-vote\") });\n    else if (a === \"reveal\") act(\"reveal\");\n    else if (a === \"keep\") act(\"keepGoing\");\n    else if (a === \"bank\") act(\"bank\");\n    else if (a === \"rotate\") act(\"rotate\");\n    else if (a === \"leave\") {\n      if (S.session && S.view && (S.view.phase === \"lobby\" || S.view.phase === \"run_over\")) act(\"leave\");\n      else leave();\n    }\n    else if (a === \"qr\") { S.showQr = true; render(true); }\n    else if (a === \"closeqr\") { S.showQr = false; render(true); }\n    else if (a === \"custom\") { S.customOpen = true; render(true); }\n    else if (a === \"closecustom\") { S.customOpen = false; render(true); }\n    else if (a === \"cue\") { S.cueIdx = (S.cueIdx || 0) + 1; render(true); }\n  });\n\n  root.addEventListener(\"toggle\", function (ev) {\n    var d = ev.target;\n    if (d && d.getAttribute && d.getAttribute(\"data-keep\")) S.open[d.getAttribute(\"data-keep\")] = d.open;\n  }, true);\n\n  root.addEventListener(\"change\", function (ev) {\n    var t = ev.target;\n    if (t.getAttribute(\"data-act\") === \"setrole\") act(\"setRole\", { targetId: t.getAttribute(\"data-id\"), role: t.value });\n    if (t.id === \"c-correct\") S.custom.correct = Number(t.value);\n    if (t.id === \"c-tier\") S.custom.tier = t.value;\n  });\n  root.addEventListener(\"input\", function (ev) {\n    var t = ev.target;\n    if (t.id === \"name\") S.name = t.value;\n    if (t.id === \"code\") { S.code = cleanCode(t.value); if (t.value !== S.code) t.value = S.code; updateJoinButton(); }\n    if (t.id === \"c-prompt\") S.custom.prompt = t.value;\n    if (t.getAttribute(\"data-choice\") != null) S.custom.choices[Number(t.getAttribute(\"data-choice\"))] = t.value;\n  });\n  root.addEventListener(\"submit\", function (ev) {\n    ev.preventDefault();\n    var f = ev.target;\n    if (f.id === \"joinform\") {\n      S.busy = true; S.error = \"\"; render(true);\n      var name = S.name.trim();\n      var code = cleanCode(S.code);\n      var ex = loadSession();\n      var p = code.length === 4\n        ? api(\"/api/rooms/join\", { method: \"POST\", body: { code: code, name: name, playerId: ex && ex.code === code ? ex.playerId : undefined, token: ex && ex.code === code ? ex.token : undefined } })\n        : api(\"/api/rooms\", { method: \"POST\", body: { name: name } });\n      p.then(function (d) { enterRoom(d, name); }).catch(function (e) { S.error = e.message; }).then(function () { S.busy = false; render(true); });\n    } else if (f.id === \"customform\") {\n      act(\"customQuestion\", { prompt: S.custom.prompt, choices: S.custom.choices, correctIndex: S.custom.correct, tier: S.custom.tier }).then(function () {\n        if (!S.error) { S.customOpen = false; S.custom = { prompt: \"\", choices: [\"\", \"\", \"\", \"\"], correct: 0, tier: \"medium\" }; render(true); }\n      });\n    }\n  });\n\n  function updateJoinButton() {\n    var btn = document.getElementById(\"joinbtn\");\n    if (!btn) return;\n    btn.textContent = S.code.length === 4 ? \"Join room\" : \"Create a room\";\n  }\n\n  function render(force) {\n    var active = document.activeElement;\n    var focusId = active && active.id ? active.id : null;\n    var selStart = focusId && active.selectionStart != null ? active.selectionStart : null;\n    var html = (!S.session || !S.view) ? homeHtml() : gameHtml();\n    if (!force && root.innerHTML === html) return;\n    // Don't clobber typing: if an input is focused and only polled data changed, still re-render but restore focus.\n    root.innerHTML = html;\n    if (focusId) {\n      var el = document.getElementById(focusId);\n      if (el) { el.focus(); try { if (selStart != null) el.setSelectionRange(selStart, selStart); } catch (e) {} }\n    }\n  }\n\n  function homeHtml() {\n    var html = '<main class=\"app no-dock\">';\n    if (S.session && !S.view) html += '<p class=\"note\">Reconnecting…</p>';\n    var showLandingButtons = S.code.length !== 4 && !S.joinOpen;\n    html += '<div class=\"landing\"' + (showLandingButtons ? \"\" : ' style=\"justify-content:flex-start;padding-top:24px\"') + '><div><p class=\"eyebrow\">Living room party game</p><h1 class=\"logo\"><span>HOT</span><span>SEAT</span></h1></div>';\n    if (showLandingButtons) {\n      html += '<div class=\"landing-actions\"><button class=\"btn btn-gold\" type=\"button\" data-act=\"bigscreen\"' + (S.busy ? \" disabled\" : \"\") + '>Open Big Screen (Laptop / TV)</button>' +\n        '<button class=\"btn btn-dark\" type=\"button\" data-act=\"joinopen\">Join on Phone</button>' + (S.error ? '<p class=\"error\">' + esc(S.error) + \"</p>\" : \"\") + \"</div>\";\n    }\n    if (S.joinOpen || S.code.length === 4) {\n      html += '<form class=\"card glow\" id=\"joinform\"><label for=\"name\">Your name</label><input id=\"name\" value=\"' + esc(S.name) + '\" maxlength=\"18\" placeholder=\"Alex\" autocomplete=\"nickname\">' +\n        '<label for=\"code\">Room code</label><input id=\"code\" value=\"' + esc(S.code) + '\" maxlength=\"4\" placeholder=\"ABCD\" autocapitalize=\"characters\" autocomplete=\"off\">' +\n        (S.error ? '<p class=\"error\">' + esc(S.error) + \"</p>\" : \"\") +\n        '<button class=\"btn btn-gold\" id=\"joinbtn\" type=\"submit\"' + (S.busy || !S.name.trim() ? \" disabled\" : \"\") + \">\" + (S.code.length === 4 ? \"Join room\" : \"Create a room\") + \"</button>\" +\n        '<p class=\"tiny\" style=\"margin-top:10px;text-align:center\">' + (S.code.length === 4 ? \"Room \" + esc(S.code) + \" is ready. Type your name and tap Join.\" : \"No code? Leave it blank to create a new room, then share the QR code.\") + \"</p></form>\";\n    }\n    return html + \"</div></main>\";\n  }\n\n  function seatBar(v) {\n    var seats = v.seats, me = v.you.role;\n    var open = v.phase === \"lobby\" || v.phase === \"run_over\";\n    if (!open) return \"\";\n    var b = function (role, label, enabled) {\n      return '<button type=\"button\" class=\"btn ' + (me === role ? \"btn-gold\" : \"btn-dark\") + '\" data-act=\"role\" data-role=\"' + role + '\"' + (S.busy || !enabled ? \" disabled\" : \"\") + \">\" + label + \"</button>\";\n    };\n    return '<div class=\"seat-bar\"><p class=\"tiny\">Pick your seat · Host ' + seats.host + \"/1 · Contestant \" + seats.contestant + \"/1 · Critics \" + seats.guesser + ' (1–8)</p><div class=\"seg\">' +\n      b(\"host\", \"Host\", seats.host === 0 || me === \"host\") +\n      b(\"contestant\", \"Contestant\", seats.contestant === 0 || me === \"contestant\") +\n      b(\"guesser\", \"Critic\", seats.guesser < 8 || me === \"guesser\") +\n      b(\"lobby\", \"Lobby\", me !== \"lobby\") + \"</div></div>\";\n  }\n\n  function ladderStripHtml(v) {\n    return '<div class=\"ladder-strip\">' + v.ladder.map(function (r, i) {\n      var cls = i === v.currentRung ? \"current\" : i < v.currentRung ? \"done\" : r.safeHaven ? \"safe\" : \"\";\n      return '<i class=\"' + cls + '\"></i>';\n    }).join(\"\") + \"</div>\";\n  }\n\n  function drawersHtml(v) {\n    var inPlay = v.phase !== \"lobby\" && v.phase !== \"run_over\";\n    var html = \"\";\n    if (inPlay) {\n      var next = v.ladder[Math.max(v.currentRung + 1, 0)] || v.ladder[0];\n      html += '<div class=\"strip-row\"><span class=\"strip-pts\">' + esc(next.label) + \" pts\" + (next.safeHaven ? \" · Safe Haven\" : \"\") + \"</span>\" + ladderStripHtml(v) + \"</div>\";\n    }\n    html += '<details class=\"drawer\" data-keep=\"scores\"' + (S.open.scores || v.phase === \"run_over\" ? \" open\" : \"\") + '><summary><span>Leaderboard</span><span>' + (v.scores[0] ? esc(v.scores[0].name) + \" · \" + pts(v.scores[0].totalPoints) : \"\") + \"</span></summary><div class=\\\"drawer-body\\\">\" +\n      '<table class=\"board\"><thead><tr><th>Name</th><th>Hot Seat</th><th>Critic</th><th>Total</th><th>Accuracy</th></tr></thead><tbody>' +\n      v.scores.map(function (r) {\n        return \"<tr><td>\" + esc(r.name) + \"</td><td>\" + pts(r.hotSeatPoints) + \"</td><td>\" + pts(r.criticPoints) + \"</td><td><strong>\" + pts(r.totalPoints) + \"</strong></td><td>\" + accuracy(r.callsCorrect, r.callsTotal) + \"</td></tr>\";\n      }).join(\"\") + \"</tbody></table></div></details>\";\n    html += '<details class=\"drawer\" data-keep=\"ladder\"' + (S.open.ladder ? \" open\" : \"\") + '><summary><span>Ladder</span><span>' + pts(v.runPoints) + ' pts</span></summary><div class=\"drawer-body\">' + ladderHtml(v, false) + \"</div></details>\";\n    return html;\n  }\n\n  function dockHtml(buttons, hint) {\n    if (!buttons && !hint) return \"\";\n    return '<div class=\"dock\"><div class=\"dock-inner\">' + (hint ? '<div class=\"hint\">' + hint + \"</div>\" : \"\") + (buttons || \"\") + \"</div></div>\";\n  }\n\n  // ---------- Host cue card ----------\n  function contestantNameOf(v) {\n    var c = v.players.filter(function (p) { return p.role === \"contestant\"; })[0];\n    return c ? c.name : \"the Contestant\";\n  }\n  function claimedLabel(v) {\n    if (v.claimedIndex == null) return \"their answer\";\n    return LETTERS[v.claimedIndex] + \", \" + v.claimedAnswer;\n  }\n  function hostCue(v) {\n    var name = contestantNameOf(v);\n    var opt = claimedLabel(v);\n    var ph = v.phase;\n    var cue = { badge: \"\", badgeCls: \"neutral\", pitch: \"\", lines: [], action: \"\" };\n    var nextRung = v.ladder[v.currentRung + 1] || null;\n    var afterNext = v.ladder[v.currentRung + 2] || null;\n    if (ph === \"lobby\" || (ph === \"run_over\" && !v.reveal)) {\n      cue.pitch = \"Welcome to Hot Seat! Climb the ladder—know it or fake it. Even ONE Critic believing you keeps you alive!\";\n      cue.lines = [v.canStart ? \"Everyone's seated. Tap Start Game when the room is ready.\" : \"Have everyone pick a role, then tap Start Game.\"];\n      cue.action = v.canStart ? \"Tap START GAME.\" : \"Need 1 Host, 1 Contestant, and 1–8 Critics.\";\n      return cue;\n    }\n    if (ph === \"answering\") {\n      cue.badge = \"Question \" + v.roundNumber;\n      cue.lines = [\n        \"Read the question out loud with drama, then read options A, B, C and D.\",\n        \"Tell \" + name + \" to lock in their answer secretly on their phone.\",\n        \"Build the suspense: \\\"Take your time, \" + name + \"… the Critics are watching.\\\"\",\n      ];\n      cue.action = \"Wait for \" + name + \" to lock in.\";\n      return cue;\n    }\n    if (ph === \"explaining\" || ph === \"voting\") {\n      var truth = v.secretResult === \"right\";\n      var allIn = ph === \"voting\" && v.guesserCount > 0 && v.votesLocked >= v.guesserCount;\n      if (v.secretResult) { cue.badge = truth ? \"Secret: Telling the Truth\" : \"Secret: Bluffing\"; cue.badgeCls = truth ? \"truth\" : \"bluff\"; }\n      if (allIn) {\n        var tv = (v.hostVotes || []).filter(function (x) { return x.vote === \"truth\"; }).length;\n        if (!truth && tv >= 1) cue.lines = [\"At least one Critic took the bait! Pause, ask why they believed it, then tap REVEAL.\"];\n        else if (!truth) cue.lines = [\"Every single Critic called BLUFF... build the tension, then tap REVEAL!\"];\n        else if (tv === 0) cue.lines = [\"All Critics think it's a bluff—they're about to be shocked! Tap REVEAL.\"];\n        else cue.lines = [\"Milk the suspense, then tap REVEAL to show the real answer!\"];\n        cue.action = \"Tap REVEAL.\";\n        return cue;\n      }\n      if (truth) {\n        cue.lines = [\n          \"Ask \" + name + \": \\\"Sell it to the Critics—why are you SO sure it's \" + opt + \"?\\\"\",\n          \"Push them: \\\"Where did you learn that? Give us a real detail!\\\"\",\n          \"Ask: \\\"\" + name + \", would you bet your whole ladder on \" + opt + \"?\\\"\",\n          \"Turn to the Critics: \\\"Look at their face—are you buying this or calling BLUFF?\\\"\",\n          \"Remind Critics: \\\"Lock in TRUTH or BLUFF on your phones now!\\\"\",\n        ];\n      } else {\n        cue.lines = [\n          \"Ask \" + name + \": \\\"Sell it to the Critics—why are you SO sure it's \" + opt + \"?\\\"\",\n          \"Push them: \\\"Where did you learn that? Give us a real detail!\\\"\",\n          \"Press harder: \\\"\" + name + \", if you're wrong, what happens to your ladder?\\\"\",\n          \"Turn to the Critics: \\\"Look at their face—are you buying this or calling BLUFF?\\\"\",\n          \"Remind Critics: \\\"Lock in TRUTH or BLUFF on your phones now!\\\"\",\n        ];\n      }\n      cue.action = ph === \"explaining\" ? \"When the interrogation's done, tap OPEN VOTING.\" : v.votesLocked + \" of \" + v.guesserCount + \" Critics locked in.\";\n      return cue;\n    }\n    if (ph === \"reveal\" || ph === \"decision\") {\n      var r = v.reveal || {};\n      if (r.toldTruth) cue.lines = [\"React big: \\\"\" + name + \" told the TRUTH and climbs to \" + pts(v.runPoints) + \" pts!\\\"\"];\n      else if (r.caught) cue.lines = [\"React: \\\"CAUGHT! Every Critic saw through it. \" + name + \" drops to the Safe Haven: \" + pts(v.runPoints) + \" pts.\\\"\"];\n      else cue.lines = [\"React: \\\"BLUFF SURVIVED! \" + r.truthVotes + \" Critic\" + (r.truthVotes === 1 ? \"\" : \"s\") + \" believed it, so \" + name + \" climbs to \" + pts(v.runPoints) + \" pts!\\\"\"];\n      if (ph === \"decision\") {\n        cue.lines.push(\"Ask \" + name + \": \\\"Do you want to lock in \" + pts(v.runPoints) + \" and WALK AWAY, or stay in the Hot Seat for \" + pts(nextRung ? nextRung.points : 0) + \"?\\\"\");\n        cue.action = name + \" chooses Keep Going or Bank & Walk Away on their phone.\";\n      } else {\n        cue.lines.push(\"Announce: \\\"\" + name + \" is staying in the Hot Seat! Next up: \" + pts(nextRung ? nextRung.points : 0) + \" pts\" + (nextRung && nextRung.safeHaven ? \" — a Safe Haven!\" : \"\") + \".\\\"\");\n        cue.action = \"Tap NEXT RUNG.\";\n      }\n      if (v.lastSafeHaven) cue.lines.push(\"Remind everyone: \\\"Your Safe Haven is \" + pts(v.lastSafeHaven) + \" pts.\\\"\");\n      return cue;\n    }\n    if (ph === \"run_over\") {\n      var top = v.scores[0];\n      var critics = v.players.filter(function (p) { return p.role === \"guesser\"; });\n      var best = null;\n      critics.forEach(function (c) {\n        var s = v.scores.filter(function (x) { return x.playerId === c.id; })[0];\n        if (s && (!best || s.criticPoints > best.criticPoints)) best = s;\n      });\n      cue.lines = [\n        \"Announce the result: \\\"\" + v.hostNote + \"\\\"\",\n        \"Read the final scores\" + (top ? \"—leader: \" + top.name + \" with \" + pts(top.totalPoints) + \" pts\" : \"\") + (best && best.criticPoints > 0 ? \". Top Critic: \" + best.name + \" with \" + pts(best.criticPoints) + \" Critic pts\" : \"\") + \"!\",\n        \"Invite the next player into the Hot Seat—tap ROTATE HOT SEAT, or let everyone re-pick roles.\",\n      ];\n      cue.action = \"Tap ROTATE HOT SEAT or START NEXT RUN.\";\n      void afterNext;\n      return cue;\n    }\n    cue.lines = [v.hostNote || \"\"];\n    return cue;\n  }\n\n  function cueHtml(v) {\n    var cue = hostCue(v);\n    var key = v.phase + \":\" + v.roundNumber + \":\" + (v.phase === \"voting\" && v.votesLocked >= v.guesserCount ? \"all\" : \"\");\n    if (S.cueKey !== key) { S.cueKey = key; S.cueIdx = 0; }\n    var idx = S.cueIdx % Math.max(cue.lines.length, 1);\n    var html = '<section class=\"cue\"><div class=\"cue-head\"><span class=\"cue-label\">HOST CUE</span>' + (cue.badge ? '<span class=\"cue-badge ' + cue.badgeCls + '\">' + esc(cue.badge) + \"</span>\" : \"\") + \"</div>\";\n    if (cue.pitch) html += '<div class=\"cue-pitch\">' + esc(cue.pitch) + \"</div>\";\n    html += '<div class=\"cue-line\">' + esc(cue.lines[idx] || \"\") + \"</div>\";\n    if (cue.action) html += '<div class=\"cue-action\">' + esc(cue.action) + \"</div>\";\n    if (cue.lines.length > 1) {\n      html += '<div class=\"cue-next\"><div class=\"cue-dots\">' + cue.lines.map(function (_, i) { return '<i class=\"' + (i === idx ? \"on\" : \"\") + '\"></i>'; }).join(\"\") + '</div><button type=\"button\" data-act=\"cue\">Next prompt ›</button></div>';\n    }\n    return html + \"</section>\";\n  }\n\n  function gameHtml() {\n    var v = S.view, isHost = v.you.role === \"host\", ph = v.phase;\n    var dock = \"\", hint = \"\";\n    var html = '<main class=\"app\">' + '<div class=\"topbar\"><span class=\"pill role-' + v.you.role + '\">' + esc(roleLabel(v.you.role)) + '</span><span class=\"who\">' + esc(v.you.name) + '</span><span style=\"display:flex;gap:6px\"><span class=\"pill\">' + esc(v.code) + '</span><button class=\"pill\" type=\"button\" data-act=\"qr\">QR</button></span></div>' +\n      (isHost ? cueHtml(v) : \"\") + seatBar(v);\n    if (S.error) html += '<p class=\"error\">' + esc(S.error) + \"</p>\";\n\n    if (ph === \"lobby\" || ph === \"run_over\") {\n      var lob = lobbyHtml(v, isHost);\n      html += lob.html;\n      dock = lob.dock; hint = lob.hint;\n    } else if (isHost) {\n      html += hostGlanceHtml(v);\n      if (ph === \"explaining\") dock = '<button class=\"btn btn-gold\" type=\"button\" data-act=\"openvoting\"' + (S.busy ? \" disabled\" : \"\") + \">Open voting</button>\";\n      if (ph === \"voting\") dock = '<button class=\"btn btn-gold\" type=\"button\" data-act=\"reveal\"' + (S.busy || v.votesLocked < v.guesserCount ? \" disabled\" : \"\") + \">Reveal</button>\";\n      if (ph === \"reveal\") dock = '<button class=\"btn btn-gold\" type=\"button\" data-act=\"next\"' + (S.busy ? \" disabled\" : \"\") + '>Next rung</button><button class=\"btn btn-dark\" type=\"button\" data-act=\"custom\"' + (S.busy ? \" disabled\" : \"\") + \">Add custom question</button>\";\n    } else {\n      if (ph === \"answering\") html += answeringHtml(v);\n      if (ph === \"explaining\") html += explainingHtml(v);\n      if (ph === \"voting\") html += votingHtml(v);\n      if (ph === \"reveal\" || ph === \"decision\") html += revealHtml(v);\n      if (ph === \"decision\" && v.you.role === \"contestant\") {\n        dock = '<div class=\"btn-row\"><button class=\"btn btn-gold\" type=\"button\" data-act=\"keep\"' + (S.busy ? \" disabled\" : \"\") + '>Keep Going</button><button class=\"btn btn-dark\" type=\"button\" data-act=\"bank\"' + (S.busy ? \" disabled\" : \"\") + \">Bank &amp; Walk Away</button></div>\";\n      }\n      if (ph === \"voting\" && v.you.role === \"guesser\" && !v.you.voted) {\n        dock = '<div class=\"btn-row\"><button class=\"btn btn-truth\" type=\"button\" data-act=\"vote\" data-vote=\"truth\"' + (S.busy ? \" disabled\" : \"\") + '>Truth</button><button class=\"btn btn-bluff\" type=\"button\" data-act=\"vote\" data-vote=\"bluff\"' + (S.busy ? \" disabled\" : \"\") + \">Bluff</button></div>\";\n      }\n    }\n    html += drawersHtml(v);\n    html += '<button class=\"leave-link\" type=\"button\" data-act=\"leave\">Leave Room</button>';\n    if (!dock && !hint) html = html.replace('<main class=\"app\">', '<main class=\"app no-dock\">');\n    html += dockHtml(dock, hint);\n    if (S.showQr) {\n      html += '<div class=\"overlay\"><div class=\"panel\"><h3 style=\"text-align:center;margin-bottom:12px\">Scan to join</h3>' + qrImg(v.code) + '<p class=\"qr-code\">' + esc(v.code) + '</p><p class=\"qr-url\" style=\"text-align:center\">' + esc(v.joinUrl) + '</p><div class=\"gap\"></div><button class=\"btn btn-gold\" type=\"button\" data-act=\"closeqr\">Close</button></div></div>';\n    }\n    if (S.customOpen) html += customHtml();\n    return html + \"</main>\";\n  }\n\n  function lobbyHtml(v, isHost) {\n    var html = \"\";\n    if (v.phase === \"run_over\" && v.reveal) html += revealHtml(v, true);\n    html += '<section class=\"card room-hero\"><span class=\"eyebrow\">Room code</span><div class=\"room-code\">' + esc(v.code) + \"</div>\" + qrImg(v.code) +\n      '<p class=\"qr-url\">' + esc(v.joinUrl) + '</p><span class=\"rule-pill\">1+ Truth vote survives · unanimous Bluff catches a liar</span></section>';\n    html += '<section class=\"card\"><div class=\"eyebrow\" style=\"margin-bottom:4px\">Players · ' + v.players.length + '</div><div class=\"roster\">' + v.players.map(function (p) {\n      var right = isHost\n        ? '<select data-act=\"setrole\" data-id=\"' + esc(p.id) + '\">' + [\"host\", \"contestant\", \"guesser\", \"lobby\"].map(function (r) {\n            return '<option value=\"' + r + '\"' + (p.role === r ? \" selected\" : \"\") + \">\" + roleLabel(r) + \"</option>\";\n          }).join(\"\") + \"</select>\"\n        : '<span class=\"role-chip ' + p.role + '\">' + esc(roleLabel(p.role)) + \"</span>\";\n      return '<div class=\"player\"><div><strong>' + esc(p.name) + '</strong>' + (p.online ? \"\" : ' <span class=\"tiny\">· away</span>') + \"</div>\" + right + \"</div>\";\n    }).join(\"\") + \"</div></section>\";\n    var dock = \"\", hint = \"\";\n    if (isHost) {\n      dock = '<button class=\"btn btn-gold\" type=\"button\" data-act=\"start\"' + (S.busy || !v.canStart ? \" disabled\" : \"\") + \">\" + (v.phase === \"run_over\" ? \"Start next run\" : \"Start Game\") + \"</button>\";\n      if (v.phase === \"run_over\") dock += '<div class=\"btn-row\"><button class=\"btn btn-violet\" type=\"button\" data-act=\"rotate\"' + (S.busy ? \" disabled\" : \"\") + '>Rotate Hot Seat</button><button class=\"btn btn-dark\" type=\"button\" data-act=\"custom\"' + (S.busy || !v.canStart ? \" disabled\" : \"\") + \">Custom question</button></div>\";\n      else dock += '<button class=\"btn btn-dark\" type=\"button\" data-act=\"custom\"' + (S.busy || !v.canStart ? \" disabled\" : \"\") + \">Add custom question</button>\";\n      if (!v.canStart) hint = \"Need 1 Host, 1 Contestant, and 1–8 Critics to start.\";\n    } else {\n      hint = v.canStart ? \"Ready to start. Waiting for the Host.\" : \"Pick an open seat at the top.\";\n    }\n    return { html: html, dock: dock, hint: hint };\n  }\n\n  function hostGlanceHtml(v) {\n    var correct = v.hostCorrectIndex !== null && v.question ? v.question.choices[v.hostCorrectIndex] : null;\n    var html = '<section class=\"glance\">';\n    if (v.question) {\n      html += '<div class=\"g full\"><div class=\"k\">Question ' + v.roundNumber + \" · \" + esc(v.question.tier) + '</div><div class=\"host-q\">' + esc(v.question.prompt) + '</div><div class=\"host-q-choices\">' +\n        v.question.choices.map(function (c, i) {\n          var cls = \"hc\" + (v.hostCorrectIndex === i ? \" correct\" : \"\") + (v.claimedIndex === i ? \" claimed\" : \"\");\n          return '<div class=\"' + cls + '\"><b>' + LETTERS[i] + \"</b><span>\" + esc(c) + \"</span>\" + (v.hostCorrectIndex === i ? '<span class=\"tag\" style=\"color:var(--emer)\">correct</span>' : \"\") + (v.claimedIndex === i ? '<span class=\"tag\" style=\"color:var(--gold2)\">pick</span>' : \"\") + \"</div>\";\n        }).join(\"\") + \"</div></div>\";\n    }\n    html += '<div class=\"g\"><div class=\"k\">Correct answer</div><div class=\"v\" style=\"color:var(--emer)\">' + esc(correct == null ? \"—\" : correct) + \"</div></div>\" +\n      '<div class=\"g\"><div class=\"k\">' + esc(contestantNameOf(v)) + ' picked</div><div class=\"v\">' + esc(v.claimedAnswer == null ? \"Still choosing\" : (v.claimedIndex != null ? LETTERS[v.claimedIndex] + \". \" : \"\") + v.claimedAnswer) + \"</div></div>\" +\n      '<div class=\"g full\"><div class=\"k\">Critic votes · live, only you see these · ' + v.votesLocked + \" of \" + v.guesserCount + ' locked in</div><div class=\"votes\">' +\n      (v.hostVotes || []).map(function (r) {\n        return '<span class=\"' + (r.vote || \"waiting\") + '\">' + esc(r.name) + \": \" + (r.vote === \"truth\" ? \"TRUTH\" : r.vote === \"bluff\" ? \"BLUFF\" : \"waiting\") + \"</span>\";\n      }).join(\"\") + \"</div></div></section>\";\n    if ((v.phase === \"reveal\" || v.phase === \"decision\") && v.reveal) return revealHtml(v, true) + html;\n    return html;\n  }\n\n  function answeringHtml(v) {\n    if (v.you.role === \"contestant\" && v.question) {\n      return '<section class=\"card glow\"><p class=\"eyebrow\">' + esc(v.question.tier) + \" · rung \" + (v.currentRung + 2) + \" · \" + pts((v.ladder[v.currentRung + 1] || {}).points) + ' pts</p><h2 class=\"hero-q\">' + esc(v.question.prompt) + '</h2><p class=\"tiny\" style=\"font-style:italic\">Tap your answer to lock it in secretly.</p><div class=\"choices\">' +\n        choicesHtml(v.question, { clickable: true, disabled: S.busy }) + \"</div></section>\";\n    }\n    return '<section class=\"card\"><p class=\"eyebrow\">Eyes on the Hot Seat</p><h2 class=\"hero-q\">' + esc(v.question ? v.question.prompt : \"\") + '</h2><p class=\"note\" style=\"text-align:left\">The Contestant is locking in an answer. Get ready to judge the story.</p><div class=\"choices\">' + choicesHtml(v.question) + \"</div></section>\";\n  }\n\n  function secretHtml(v) {\n    if (!v.secretResult) return \"\";\n    return '<div class=\"secret ' + (v.secretResult === \"right\" ? \"secret-right\" : \"secret-wrong\") + '\"><div class=\"big\">' + (v.secretResult === \"right\" ? \"RIGHT!\" : \"WRONG!\") + '</div><div class=\"sub\">' + (v.secretResult === \"right\" ? \"Tell the Truth!\" : \"Bluff It!\") + \"</div></div>\";\n  }\n\n  function claimedHtml(v, label) {\n    return '<p class=\"eyebrow\" style=\"margin-top:12px\">' + esc(label) + '</p><div class=\"choice claimed claimed-card\"><span class=\"ltr\">' + (v.claimedIndex != null ? LETTERS[v.claimedIndex] : \"\") + \"</span><span>\" + esc(v.claimedAnswer) + \"</span></div>\";\n  }\n\n  function explainingHtml(v) {\n    var html = '<section class=\"card\">' + (v.secretResult ? secretHtml(v) : '<p class=\"note\">Listen to the explanation. Voting opens next.</p>');\n    if (v.question) html += '<h2 class=\"hero-q\" style=\"margin-top:12px\">' + esc(v.question.prompt) + \"</h2>\";\n    html += claimedHtml(v, \"Answer locked in\");\n    if (v.you.role === \"contestant\") html += '<p class=\"note\" style=\"margin-top:12px\">Sell it out loud. Only you and the Host know if you were right.</p>';\n    return html + \"</section>\";\n  }\n\n  function votingHtml(v) {\n    var html = '<section class=\"card\">' + secretHtml(v);\n    if (v.question) html += '<h2 class=\"hero-q\" style=\"margin-top:12px\">' + esc(v.question.prompt) + \"</h2>\";\n    html += claimedHtml(v, contestantNameOf(v) + \"'s answer\");\n    if (v.you.role === \"guesser\") {\n      if (v.you.voted) html += '<p class=\"note\" style=\"margin-top:14px\">Vote locked: <strong>' + esc((v.you.myVote || \"\").toUpperCase()) + \"</strong>. Waiting for the reveal.</p>\";\n      else html += '<p class=\"note\" style=\"margin-top:14px;font-style:italic\">Is ' + esc(contestantNameOf(v)) + \" telling the truth? Vote below.</p>\";\n    } else html += '<p class=\"note\" style=\"margin-top:14px\">Critics are voting on their own phones. ' + v.votesLocked + \" of \" + v.guesserCount + \" locked in.</p>\";\n    return html + \"</section>\";\n  }\n\n  function revealHtml(v, compact) {\n    var r = v.reveal;\n    if (!r) return \"\";\n    var html = '<section class=\"card\"><div class=\"stamp-wrap\">' + stampHtmlPhone(r) + \"</div>\";\n    html += '<div class=\"reveal-lines\"><div class=\"ans\">Correct answer: <strong style=\"color:var(--emer)\">' + esc(r.correctAnswer) + \"</strong></div><div class=\\\"note\\\">\" + esc(contestantNameOf(v)) + \" picked: <strong>\" + esc(r.claimedAnswer) + \"</strong></div>\";\n    if (!r.toldTruth) html += '<div class=\"note\">' + r.truthVotes + \" of \" + r.votes.length + \" Critics voted Truth · \" + (r.caught ? \"Unanimous Bluff: caught!\" : \"1+ Truth vote survives!\") + \"</div>\";\n    html += \"</div>\";\n    html += '<div class=\"vote-list\">' + r.votes.map(function (x) {\n      return '<div class=\"vote-chip ' + x.vote + '\"><b>' + esc(x.name) + \"</b><span>\" + x.vote.toUpperCase() + \" · \" + (x.accurate ? \"+500\" : \"miss\") + \"</span></div>\";\n    }).join(\"\") + \"</div>\";\n    if (v.phase === \"decision\" && v.you.role !== \"contestant\") html += '<p class=\"note\" style=\"margin-top:12px\">' + esc(contestantNameOf(v)) + \" is deciding: Keep Going or Bank &amp; Walk Away · \" + pts(v.runPoints) + \" pts.</p>\";\n    if (v.phase === \"decision\" && v.you.role === \"contestant\") html += '<p class=\"note\" style=\"margin-top:12px\">You have <strong style=\"color:var(--gold2)\">' + pts(v.runPoints) + \"</strong> pts on the ladder.</p>\";\n    if (v.phase === \"run_over\") html += '<p class=\"note\" style=\"margin-top:12px\">' + esc(v.hostNote) + \"</p>\";\n    if (v.phase === \"reveal\" && v.you.role === \"contestant\") html += '<p class=\"note\" style=\"margin-top:12px\">Keeping going! Waiting for the Host to start the next rung.</p>';\n    return html + \"</section>\";\n  }\n\n  function stampHtmlPhone(r) {\n    if (r.toldTruth) return '<div class=\"stamp truth\">Truth!<small>Climbed</small></div>';\n    if (r.caught) return '<div class=\"stamp caught\">Caught!<small>Bluff</small></div>';\n    return '<div class=\"stamp survived\">Survived!<small>Bluff</small></div>';\n  }\n\n  function customHtml() {\n    var c = S.custom;\n    return '<div class=\"overlay\"><form class=\"panel\" id=\"customform\"><h3 style=\"margin-bottom:12px\">Custom question</h3><label for=\"c-prompt\">Question</label><textarea id=\"c-prompt\" rows=\"3\">' + esc(c.prompt) + \"</textarea>\" +\n      c.choices.map(function (ch, i) { return '<label>Choice ' + LETTERS[i] + '</label><input data-choice=\"' + i + '\" id=\"c-choice-' + i + '\" value=\"' + esc(ch) + '\">'; }).join(\"\") +\n      '<label for=\"c-correct\">Correct answer</label><select id=\"c-correct\">' + LETTERS.map(function (l, i) { return '<option value=\"' + i + '\"' + (c.correct === i ? \" selected\" : \"\") + \">Choice \" + l + \"</option>\"; }).join(\"\") + \"</select>\" +\n      '<label for=\"c-tier\">Tier</label><select id=\"c-tier\">' + [\"easy\", \"medium\", \"hard\", \"wildcard\"].map(function (t) { return '<option value=\"' + t + '\"' + (c.tier === t ? \" selected\" : \"\") + \">\" + t.charAt(0).toUpperCase() + t.slice(1) + \"</option>\"; }).join(\"\") + \"</select>\" +\n      (S.error ? '<p class=\"error\">' + esc(S.error) + \"</p>\" : \"\") +\n      '<button class=\"btn btn-gold\" type=\"submit\"' + (S.busy ? \" disabled\" : \"\") + '>Use this question</button><div class=\"gap\"></div><button class=\"btn btn-dark\" type=\"button\" data-act=\"closecustom\">Cancel</button></form></div>';\n  }\n\n  // Enable join button as the name is typed.\n  root.addEventListener(\"input\", function (ev) {\n    if (ev.target.id === \"name\") {\n      var btn = document.getElementById(\"joinbtn\");\n      if (btn) btn.disabled = S.busy || !S.name.trim();\n    }\n  });\n\n  render(true);\n})();\n" + "<\/script></body></html>";

function send(res, status, body, type, extra) {
  const headers = Object.assign({ "content-type": type || "application/json; charset=utf-8", "cache-control": "no-store" }, extra || {});
  res.writeHead(status, headers);
  res.end(body);
}
function json(res, status, obj) { send(res, status, JSON.stringify(obj), "application/json; charset=utf-8"); }

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => {
      data += chunk;
      if (data.length > 64 * 1024) { reject(new GameError("Request too large.", 413)); req.destroy(); }
    });
    req.on("end", () => {
      if (!data) return resolve({});
      try { resolve(JSON.parse(data)); } catch (e) { reject(new GameError("Invalid JSON.")); }
    });
    req.on("error", reject);
  });
}

async function handle(req, res) {
  const url = new URL(req.url, "http://localhost");
  const p = url.pathname;
  const method = req.method || "GET";

  if (method === "GET" && (p === "/" || p === "/index.html" || /^\/screen(\/[A-Za-z]{0,4})?\/?$/.test(p))) {
    return send(res, 200, PAGE, "text/html; charset=utf-8");
  }
  const joinPath = p.match(/^\/join\/([A-Za-z]{4})\/?$/);
  if (method === "GET" && joinPath) {
    return send(res, 302, "", "text/plain", { location: "/?room=" + joinPath[1].toUpperCase() });
  }
  if (method === "GET" && p === "/favicon.ico") return send(res, 204, "", "image/x-icon");

  if (method === "GET" && p === "/api/info") {
    return json(res, 200, { lanUrl: currentBaseUrl(), lanIp: LAN_IP, port: PORT, triviaCount: TRIVIA.length });
  }

  if (method === "GET" && p === "/api/qr") {
    let text = url.searchParams.get("text") || "";
    const code = normalizeCode(url.searchParams.get("code") || "");
    if (!text && code.length === 4) text = joinUrlFor(code);
    if (!text) throw new GameError("Missing text.");
    if (text.length > 180) throw new GameError("QR text is too long.");
    return send(res, 200, QR.svg(text), "image/svg+xml; charset=utf-8");
  }

  if (method === "POST" && p === "/api/rooms") {
    allowRoomCreate(req);
    const body = await readBody(req);
    const state = createRoom();
    if (body.screen || !body.name) {
      return json(res, 200, { code: state.code, screen: true, lanUrl: currentBaseUrl(), joinUrl: joinUrlFor(state.code) });
    }
    const joined = joinRoom(state, body.name);
    const player = state.players.find((x) => x.id === joined.playerId);
    return json(res, 200, { code: state.code, playerId: joined.playerId, token: joined.token, view: publicView(state, player), lanUrl: currentBaseUrl(), joinUrl: joinUrlFor(state.code) });
  }

  if (method === "POST" && p === "/api/rooms/join") {
    const body = await readBody(req);
    const state = getRoom(body.code);
    const joined = joinRoom(state, body.name, { playerId: body.playerId, token: body.token });
    const player = state.players.find((x) => x.id === joined.playerId);
    return json(res, 200, { code: state.code, playerId: joined.playerId, token: joined.token, view: publicView(state, player), lanUrl: currentBaseUrl(), joinUrl: joinUrlFor(state.code) });
  }

  const m = p.match(/^\/api\/rooms\/([^/]+)(\/screen|\/action)?\/?$/);
  if (m) {
    const state = getRoom(m[1]);
    if (method === "GET" && m[2] === "/screen") { touch(state); return json(res, 200, stageView(state)); }
    if (method === "GET" && !m[2]) {
      const player = findPlayer(state, url.searchParams.get("playerId"), url.searchParams.get("token"));
      touch(state);
      return json(res, 200, publicView(state, player));
    }
    if (method === "POST" && m[2] === "/action") {
      const body = await readBody(req);
      const player = findPlayer(state, body.playerId, body.token);
      runAction(state, player, body);
      if (body.type === "leave") return json(res, 200, { ok: true, left: true });
      return json(res, 200, publicView(state, player));
    }
  }

  if (method === "GET") return send(res, 302, "", "text/plain", { location: "/" });
  throw new GameError("Not found.", 404);
}

function requestHandler(req, res) {
  requestStore.run({ baseUrl: baseUrlForRequest(req) }, () => handle(req, res)).catch((err) => {
    const status = err instanceof GameError ? err.status : 500;
    if (!(err instanceof GameError)) console.error(err);
    if (!res.headersSent) json(res, status, { error: err.message || "Something went wrong." });
    else res.end();
  });
}

const server = http.createServer(requestHandler);

function listenOn(port, attemptsLeft) {
  return new Promise((resolve, reject) => {
    const onError = (err) => {
      server.removeListener("listening", onListening);
      if ((err.code === "EADDRINUSE" || err.code === "EACCES") && attemptsLeft > 0 && port < 65535) {
        resolve(listenOn(port + 1, attemptsLeft - 1));
      } else reject(err);
    };
    const onListening = () => {
      server.removeListener("error", onError);
      resolve(server.address().port);
    };
    server.once("error", onError);
    server.once("listening", onListening);
    const ret = server.listen(port, "0.0.0.0");
    // Some hosts stub listen() and bind the exported server themselves.
    if (ret === server && !server.listening) {
      server.removeListener("error", onError);
      server.removeListener("listening", onListening);
      resolve(port);
    }
  });
}

setInterval(sweepRooms, 60 * 1000).unref();

(async () => {
  const preferred = Number(process.env.PORT) || 3000;
  try {
    // When PORT is fixed by the platform (Render) or by the user, never fall back to another port.
    PORT = await listenOn(preferred, ON_RENDER || process.env.PORT ? 0 : 50);
  } catch (err) {
    console.error("Could not start Hot Seat:", err.message);
    process.exit(1);
  }
  LAN_IP = detectLanIp();
  LAN_URL = "http://" + LAN_IP + ":" + PORT;
  const line = "─".repeat(58);
  console.log("");
  console.log(line);
  if (ON_RENDER || ENV_PUBLIC_URL) console.log("   HOT SEAT  ·  web server is running!");
  else console.log("   HOT SEAT  ·  local Wi-Fi party game is running!");
  console.log(line);
  if (PORT !== preferred) console.log("   (Port " + preferred + " was busy, so using port " + PORT + ".)");
  console.log("");
  const SHOWN_URL = ENV_PUBLIC_URL || LAN_URL;
  if (ON_RENDER || ENV_PUBLIC_URL) {
    console.log("   Listening on 0.0.0.0:" + PORT);
    console.log("   Public URL:                  " + SHOWN_URL);
  } else {
    console.log("   On this laptop, open:        " + LAN_URL);
    console.log("   On phones (same Wi-Fi):      " + LAN_URL);
  }
  console.log("");
  console.log("   1. On the laptop, tap  OPEN BIG SCREEN (LAPTOP / TV).");
  console.log("   2. Everyone else scans the QR code on the Big Screen");
  console.log("      (or opens the link above), types their name, and joins.");
  console.log("   3. Each player picks Host, Contestant, or Critic on their phone.");
  console.log("");
  if (!(ON_RENDER || ENV_PUBLIC_URL)) console.log("   Phones must be on the SAME Wi-Fi as this laptop.");
  if (!(ON_RENDER || ENV_PUBLIC_URL) && LAN_IP === "127.0.0.1") console.log("   WARNING: No Wi-Fi address found. Connect this laptop to Wi-Fi and restart.");
  if (!(ON_RENDER || ENV_PUBLIC_URL)) console.log("   Keep this Terminal window open while you play. Press Ctrl+C to stop.");
  console.log(line);
  console.log("");
  console.log("HOT_SEAT_READY " + (ENV_PUBLIC_URL || LAN_URL));

  if (process.platform === "darwin" && process.env.NO_OPEN !== "1" && !ON_RENDER) {
    try { spawn("open", [LAN_URL], { stdio: "ignore", detached: true }).unref(); } catch (e) {}
  }
})();

process.on("SIGINT", () => { console.log("\nHot Seat stopped. Thanks for playing!"); process.exit(0); });

module.exports = requestHandler;
module.exports.server = server;
