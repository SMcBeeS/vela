// A curated demo catalog. Durations are in minutes, followed by episode counts per season.
const titles = [
  ['dune','Dune: Part Two','Movie',2024,8.5,'PG-13','Sci-Fi, Adventure',167,[], 'Paul Atreides joins Chani and the Fremen to seek revenge against those who destroyed his family.'],
  ['jjk','Jujutsu Kaisen','Anime',2020,8.5,'TV-MA','Action, Fantasy',24,[24,23,12], 'Yuji joins a school of sorcerers after swallowing a cursed object to save a friend. Now he shares his body with the most dangerous curse of all.'],
  ['interstellar','Interstellar','Movie',2014,8.7,'PG-13','Sci-Fi, Drama',169,[], 'With Earth running out of food, a former pilot leaves his children behind to search for a new home among the stars.'],
  ['shogun','Shōgun','TV Show',2024,8.6,'TV-MA','Drama, History',58,[10], 'A shipwrecked English sailor and a gifted interpreter become unexpected allies to a powerful lord in feudal Japan.'],
  ['stranger','Stranger Things','TV Show',2016,8.6,'TV-14','Sci-Fi, Mystery',55,[8,9,8,9,8], 'A boy vanishes in small-town Indiana. His friends follow a trail of strange signals to a girl with extraordinary powers.'],
  ['arcane','Arcane','TV Show',2021,9.0,'TV-14','Fantasy, Action',41,[9,9], 'Two sisters find themselves on opposite sides of a bitter conflict as a dangerous discovery divides the cities of Piltover and Zaun.'],
  ['batman','The Batman','Movie',2022,7.8,'PG-13','Crime, Action',176,[], 'A series of coded messages draws Batman into a conspiracy that reaches deep into Gotham and his own family history.'],
  ['titan','Attack on Titan','Anime',2013,9.1,'TV-MA','Action, Fantasy',24,[25,12,22,30], 'When the walls protecting humanity fall, Eren and his friends join the Scouts to learn what lies beyond them.'],
  ['bad','Breaking Bad','TV Show',2008,9.5,'TV-MA','Crime, Drama',48,[7,13,13,13,16], 'A chemistry teacher teams up with a former student to secure his family’s future. Each compromise pulls him deeper into the criminal world.'],
  ['last','The Last of Us','TV Show',2023,8.6,'TV-MA','Drama, Adventure',56,[9,7], 'A hardened survivor agrees to escort a teenage girl across a shattered America. Their unlikely bond may change the future of humanity.'],
  ['demon','Demon Slayer','Anime',2019,8.6,'TV-14','Fantasy, Action',24,[26,18,11,8], 'Tanjiro joins the Demon Slayer Corps after an attack on his family, determined to find a way to turn his sister back into a human.'],
  ['oppenheimer','Oppenheimer','Movie',2023,8.3,'R','History, Drama',180,[], 'J. Robert Oppenheimer leads a secret wartime research project and spends the rest of his life facing the consequences.'],
  ['dragon','House of the Dragon','TV Show',2022,8.3,'TV-MA','Fantasy, Drama',60,[10,8,8], 'A struggle over succession splits the Targaryen dynasty, turning one royal family into two rival courts.'],
  ['spider','Spider-Man: Across the Spider-Verse','Movie',2023,8.6,'PG','Animation, Adventure',140,[], 'Miles Morales crosses the multiverse with Gwen and discovers a whole society of Spider-People who disagree about his destiny.'],
  ['solo','Solo Leveling','Anime',2024,8.6,'TV-MA','Action, Fantasy',24,[12,13], 'An overlooked hunter emerges from a deadly dungeon with the power to grow stronger each time he fights.'],
  ['fallout','Fallout','TV Show',2024,8.3,'TV-MA','Sci-Fi, Adventure',55,[8,8], 'A sheltered vault dweller surfaces in a strange wasteland, where a missing father and a mysterious stranger lead her west.'],
  ['piece','One Piece','Anime',1999,9.0,'TV-14','Adventure, Comedy',24,[61,16,14,39,13,52], 'Luffy gathers an eccentric crew and sets sail for a legendary treasure that would make him King of the Pirates.'],
  ['chainsaw','Chainsaw Man','Anime',2022,8.3,'TV-MA','Action, Fantasy',24,[12], 'A young devil hunter gets a second chance at life when his loyal companion becomes part of his heart.'],
  ['bear','The Bear','TV Show',2022,8.5,'TV-MA','Comedy, Drama',32,[8,10,10,10,8], 'A fine dining chef comes home to Chicago to run his family’s sandwich shop with a fiercely independent kitchen crew.'],
  ['frieren','Frieren: Beyond Journey’s End','Anime',2023,9.0,'TV-14','Adventure, Fantasy',24,[28,10], 'An elf mage retraces the steps of a quest she completed decades ago, hoping to understand the friends she outlived.'],
  ['blade','Blade Runner 2049','Movie',2017,8.0,'R','Sci-Fi, Mystery',164,[], 'A discovery under a dead tree sends Officer K in search of a former blade runner who vanished thirty years earlier.'],
  ['inception','Inception','Movie',2010,8.8,'PG-13','Sci-Fi, Action',148,[], 'A specialist in stolen dreams is offered a way home if his team can plant an idea in someone else’s mind.'],
  ['blue','Blue Lock','Anime',2022,8.2,'TV-14','Sports, Drama',24,[24,14], 'Hundreds of promising football players enter a grueling contest to become the striker who can take Japan to the top.'],
  ['spy','Spy x Family','Anime',2022,8.3,'TV-14','Comedy, Action',24,[25,12,13], 'A spy builds a family for a mission. His new wife is an assassin and their adopted daughter can read minds.'],
  ['severance','Severance','TV Show',2022,8.7,'TV-MA','Mystery, Sci-Fi',50,[9,10], 'Office workers with separate memories for work and home begin to question what their employer is hiding on the severed floor.'],
  ['beef','Beef','TV Show',2023,8.0,'TV-MA','Drama, Comedy',34,[10,8], 'A near miss in a parking lot spirals into a feud that consumes the lives of two strangers in Los Angeles.'],
  ['arrival','Arrival','Movie',2016,7.9,'PG-13','Sci-Fi, Drama',116,[], 'When mysterious vessels appear around the globe, a linguist is asked to find a way to communicate with their visitors.'],
  ['whiplash','Whiplash','Movie',2014,8.5,'R','Music, Drama',106,[], 'A talented young drummer wins a place in a prestigious jazz ensemble under a conductor whose demands keep escalating.'],
  ['wild','The Wild Robot','Movie',2024,8.2,'PG','Animation, Adventure',102,[], 'Stranded on an island, a service robot learns the language of the animals and takes an orphaned gosling under her wing.'],
  ['suzume','Suzume','Anime',2022,7.6,'PG','Adventure, Fantasy',122,[], 'A mysterious door opens in an abandoned resort, sending Suzume on a journey across Japan to prevent a series of disasters.']
].map(([id,name,type,year,rating,age,genres,minutes,seasons,description]) => ({
  id,name,type,year,rating,age,genres,minutes,seasons,description,
  poster:'assets/'+id+'.jpg', wide:'assets/'+id+'-wide.'+(id==='dune'?'png':'jpg')
}));
const catalog = Object.fromEntries(titles.map(t=>[t.id,t]));
const featured = ['dune','arcane','batman','demon','last'];
const trending = ['last','solo','oppenheimer','dragon','spider','titan','fallout','blade','bad','demon','piece','severance'];
const popular = ['inception','wild','arrival','batman','whiplash','interstellar','blade','dune','spider','oppenheimer'];
const anime = ['demon','chainsaw','frieren','blue','piece','spy','jjk','suzume','titan','solo'];
const series = ['severance','bad','arcane','bear','fallout','beef','shogun','stranger','last','dragon'];
