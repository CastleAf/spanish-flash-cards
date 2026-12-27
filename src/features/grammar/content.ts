import type { TenseId } from '../../domain/conjugation';

/** Spanish inside English text is marked _like this_. */
export interface Section {
  title: string;
  text?: string[];
  /** Spanish on the left, English on the right. */
  rows?: [es: string, en: string][];
}
export interface Article {
  id: string;
  title: string;
  subtitle: string;
  sections: Section[];
}

const page = (
  use: string[],
  form: string[],
  examples: [string, string][],
): Section[] => [
  { title: 'When to use it', text: use },
  { title: 'How to form it', text: form },
  { title: 'Examples', rows: examples },
];

export const TENSE_PAGES: Record<TenseId, Section[]> = {
  presente: page(
    [
      'What happens now, what happens regularly, and what is generally true.',
      'Also plans for the near future, and how long something has been going on: _vivo aquí desde hace dos años_.',
    ],
    [
      'Replace the ending. _-ar_: _-o, -as, -a, -amos, -áis, -an_. _-er_: _-o, -es, -e, -emos, -éis, -en_. _-ir_: like _-er_, but _-imos_ and _-ís_.',
      'Many verbs change their stem except in the _nosotros_ and _vosotros_ forms: _pensar → pienso, pensamos_; _poder → puedo, podemos_; _pedir → pido, pedimos_.',
      'Some are irregular only in the _yo_ form: _hago, pongo, salgo, conozco, sé_.',
    ],
    [
      ['Trabajo en Madrid.', 'I work in Madrid.'],
      ['¿Qué hacéis?', 'What are you doing?'],
      ['Mañana te llamo.', "I'll call you tomorrow."],
    ],
  ),
  perfecto: page(
    [
      'In most of Spain, for something that happened in a period that is not over yet: _hoy, esta semana, este año_.',
      'Also for experiences and news, with no date given: _ya, todavía no, nunca, alguna vez_.',
      'For a finished period (_ayer, el año pasado_), use the _pretérito indefinido_.',
    ],
    [
      'The present of _haber_ (_he, has, ha, hemos, habéis, han_) and the participle (_hablado, comido, vivido_).',
      'The participle never changes, and nothing goes between the two words. Common irregular participles: _hecho, dicho, visto, puesto, escrito, abierto, vuelto, roto, muerto_.',
    ],
    [
      ['Hoy he comido con Ana.', 'I had lunch with Ana today.'],
      ['¿Habéis estado en Sevilla?', 'Have you ever been to Seville?'],
      ['Todavía no ha llegado.', "He hasn't arrived yet."],
    ],
  ),
  indefinido: page(
    [
      'A finished action in a finished period: _ayer, el lunes, en 2010, hace dos años_.',
      'It moves a story forward: first this happened, then that.',
    ],
    [
      '_-ar_: _-é, -aste, -ó, -amos, -asteis, -aron_. _-er_ and _-ir_: _-í, -iste, -ió, -imos, -isteis, -ieron_.',
      'A group of common verbs has a new stem and unstressed endings (_-e, -iste, -o, -imos, -isteis, -ieron_): _tener → tuve, estar → estuve, poder → pude, poner → puse, saber → supe, hacer → hice, querer → quise, venir → vine_.',
      '_Decir_ and _traer_ take _-eron_: _dijeron, trajeron_. _Ser_ and _ir_ share the same forms: _fui, fuiste, fue_.',
    ],
    [
      ['Ayer vi a tu hermano.', 'I saw your brother yesterday.'],
      [
        'Vivieron tres años en Bilbao.',
        'They lived in Bilbao for three years.',
      ],
      ['¿Qué hicisteis el sábado?', 'What did you do on Saturday?'],
    ],
  ),
  imperfecto: page(
    [
      'What used to happen, and what was going on at the time.',
      'Descriptions in the past: people, places, weather, age, the time.',
    ],
    [
      '_-ar_: _-aba, -abas, -aba, -ábamos, -abais, -aban_. _-er_ and _-ir_: _-ía, -ías, -ía, -íamos, -íais, -ían_.',
      'Only three verbs are irregular: _ser_ (_era_), _ir_ (_iba_) and _ver_ (_veía_), with verbs built on _ver_, such as _prever_.',
    ],
    [
      ['De niño jugaba al fútbol.', 'As a child I used to play football.'],
      ['Eran las tres y llovía.', "It was three o'clock and it was raining."],
      ['Leía cuando llamaste.', 'I was reading when you called.'],
    ],
  ),
  pluscuamperfecto: page(
    ['What had already happened before another moment in the past.'],
    [
      'The imperfect of _haber_ (_había, habías, había, habíamos, habíais, habían_) and the participle.',
    ],
    [
      [
        'Cuando llegué, ya habían cenado.',
        'When I arrived, they had already had dinner.',
      ],
      ['Nunca había visto el mar.', 'I had never seen the sea.'],
    ],
  ),
  futuro: page(
    [
      'Predictions and promises. For plans, everyday Spanish prefers _ir a_ and the infinitive: _voy a salir_.',
      'Also a guess about the present: _serán las diez_ means “it must be about ten”.',
    ],
    [
      'Add _-é, -ás, -á, -emos, -éis, -án_ to the whole infinitive, for all verbs.',
      'Some verbs shorten or change the stem: _tendré, pondré, vendré, saldré, podré, sabré, querré, haré, diré, habré_.',
    ],
    [
      ['Mañana lloverá.', 'It will rain tomorrow.'],
      ['Te ayudaré.', "I'll help you."],
      ['¿Dónde estará Luis?', 'I wonder where Luis is.'],
    ],
  ),
  'futuro-perfecto': page(
    [
      'What will be finished by a moment in the future.',
      'Also a guess about something that has just happened: _habrá salido_ means “he must have gone out”.',
    ],
    [
      'The future of _haber_ (_habré, habrás, habrá, habremos, habréis, habrán_) and the participle.',
    ],
    [
      ['El viernes ya habré terminado.', 'I will have finished by Friday.'],
      ['Se habrán perdido.', 'They must have got lost.'],
    ],
  ),
  condicional: page(
    [
      'What would happen, and polite requests and advice.',
      'With _si_ and the imperfect subjunctive, for unreal situations: _si tuviera tiempo, iría_.',
    ],
    [
      'Add _-ía, -ías, -ía, -íamos, -íais, -ían_ to the whole infinitive.',
      'The irregular stems are the same as in the future: _tendría, haría, diría, podría_.',
    ],
    [
      ['Me gustaría un café.', 'I would like a coffee.'],
      ['¿Podrías ayudarme?', 'Could you help me?'],
      ['Yo que tú, no iría.', "If I were you, I wouldn't go."],
    ],
  ),
  'condicional-perfecto': page(
    ['What would have happened, but did not.'],
    [
      'The conditional of _haber_ (_habría, habrías, habría, habríamos, habríais, habrían_) and the participle.',
    ],
    [
      ['Yo habría dicho que no.', 'I would have said no.'],
      [
        'Habríamos ido, pero llovía.',
        'We would have gone, but it was raining.',
      ],
    ],
  ),
  'subjuntivo-presente': page(
    [
      'After _que_, when the first part expresses a wish, a feeling, a doubt, a denial or a need and the subject changes: _quiero que vengas, no creo que sea verdad_.',
      'After _cuando_ for the future (_cuando llegues_), after _para que_, and after _ojalá_.',
    ],
    [
      'Take the _yo_ form of the present, drop the _-o_ and swap the vowels. _-ar_: _-e, -es, -e, -emos, -éis, -en_. _-er_ and _-ir_: _-a, -as, -a, -amos, -áis, -an_. So _tengo → tenga_.',
      'Six verbs do not follow the _yo_ form: _ser_ (_sea_), _ir_ (_vaya_), _haber_ (_haya_), _estar_ (_esté_), _dar_ (_dé_) and _saber_ (_sepa_).',
    ],
    [
      ['Espero que estéis bien.', 'I hope you are well.'],
      ['Llámame cuando llegues.', 'Call me when you arrive.'],
      ['No creo que venga.', "I don't think she's coming."],
    ],
  ),
  'subjuntivo-imperfecto': page(
    [
      'The same triggers as the present subjunctive, when the main verb is in the past or the conditional: _quería que vinieras_.',
      'After _si_ for something unreal: _si fuera rico…_',
    ],
    [
      'Take the _ellos_ form of the _pretérito indefinido_, drop _-ron_, and add _-ra, -ras, -ra, -ramos, -rais, -ran_: _tuvieron → tuviera_. The _nosotros_ form takes an accent: _tuviéramos_.',
      'There is a second set of endings with the same meaning: _-se, -ses, -se, -semos, -seis, -sen_.',
    ],
    [
      [
        'Si tuviera dinero, viajaría más.',
        'If I had money, I would travel more.',
      ],
      ['Quería que me ayudaras.', 'I wanted you to help me.'],
      ['Ojalá estuvieras aquí.', 'I wish you were here.'],
    ],
  ),
  'subjuntivo-perfecto': page(
    [
      'After the same triggers as the present subjunctive, for something that has already happened or will be finished.',
    ],
    [
      'The present subjunctive of _haber_ (_haya, hayas, haya, hayamos, hayáis, hayan_) and the participle.',
    ],
    [
      ['Me alegro de que hayas venido.', "I'm glad you've come."],
      [
        'Cuando hayáis terminado, avisadme.',
        'Let me know when you have finished.',
      ],
    ],
  ),
  'subjuntivo-pluscuamperfecto': page(
    [
      'For a past that did not happen, above all after _si_: _si lo hubiera sabido…_',
      'The other half of the sentence takes the _condicional perfecto_, or _hubiera_ again.',
    ],
    [
      'The imperfect subjunctive of _haber_ (_hubiera_ or _hubiese_) and the participle.',
    ],
    [
      [
        'Si lo hubiera sabido, te habría llamado.',
        'If I had known, I would have called you.',
      ],
      ['Ojalá hubiéramos ido.', 'I wish we had gone.'],
    ],
  ),
  imperativo: page(
    [
      'Orders, instructions, invitations and advice. In Spain it is common and does not sound rude among friends.',
      'Use _tú_ and _vosotros_ with people you know, and _usted_ and _ustedes_ to be formal.',
    ],
    [
      '_Tú_: the _él_ form of the present (_habla, come_). Eight verbs are short: _di, haz, ve, pon, sal, sé, ten, ven_.',
      '_Vosotros_: the infinitive with _-d_ instead of _-r_: _hablad, comed, id_. The other persons use the present subjunctive.',
      'Pronouns go on the end: _dímelo, siéntate_. _Vosotros_ drops the _-d_ before _os_: _sentaos_.',
    ],
    [
      ['Ven aquí.', 'Come here.'],
      ['Mirad esto.', 'Look at this.'],
      ['Pase, por favor.', 'Come in, please.'],
    ],
  ),
  'imperativo-negativo': page(
    ['Telling someone not to do something.'],
    [
      '_No_ and the present subjunctive, for every person: _no hables, no habléis_.',
      'Pronouns go before the verb: _no me lo digas, no te sientes_.',
    ],
    [
      ['No te preocupes.', "Don't worry."],
      ['No toquéis nada.', "Don't touch anything."],
      ['No lo haga.', "Don't do it."],
    ],
  ),
};

export const TOPICS: Article[] = [
  {
    id: 'ser-estar',
    title: 'Ser or estar',
    subtitle: 'Two verbs for “to be”',
    sections: [
      {
        title: 'Ser: what something is',
        text: [
          'Identity, origin, profession, character, material, the time and the date.',
          'Also where an event takes place.',
        ],
        rows: [
          ['Soy profesora.', "I'm a teacher."],
          ['Son de Granada.', "They're from Granada."],
          ['La mesa es de madera.', 'The table is made of wood.'],
          ['La fiesta es en mi casa.', 'The party is at my place.'],
        ],
      },
      {
        title: 'Estar: how or where something is',
        text: [
          'Location of people and things, moods, health, and states that result from a change.',
          'Also with the gerund, for what is happening right now.',
        ],
        rows: [
          ['Estoy en el trabajo.', "I'm at work."],
          ['Está cansada.', "She's tired."],
          ['La puerta está cerrada.', 'The door is closed.'],
          ['Estamos cenando.', "We're having dinner."],
        ],
      },
      {
        title: 'Adjectives that change meaning',
        rows: [
          ['ser listo / estar listo', 'to be clever / to be ready'],
          ['ser aburrido / estar aburrido', 'to be boring / to be bored'],
          ['ser malo / estar malo', 'to be bad / to be ill (or taste bad)'],
          ['ser rico / estar rico', 'to be rich / to taste good'],
          ['ser verde / estar verde', 'to be green / to be unripe'],
        ],
      },
      {
        title: 'Watch out',
        text: [
          '“Permanent or temporary” is only a rough guide: _está muerto_ (he is dead) is permanent, and _es joven_ (he is young) is not.',
          'To say that something exists, use _hay_: _hay un banco en la plaza_, but _el banco está en la plaza_.',
        ],
      },
    ],
  },
  {
    id: 'por-para',
    title: 'Por or para',
    subtitle: 'Cause and way, or goal and destination',
    sections: [
      {
        title: 'Para: where it is heading',
        text: ['Purpose, recipient, destination, deadline and opinion.'],
        rows: [
          ['Estudio para aprender.', 'I study in order to learn.'],
          ['Es para ti.', "It's for you."],
          ['Salimos para Valencia.', "We're leaving for Valencia."],
          ['Lo necesito para el lunes.', 'I need it by Monday.'],
          ['Para mí, es caro.', 'In my opinion, it’s expensive.'],
        ],
      },
      {
        title: 'Por: why, how or through where',
        text: [
          'Cause, exchange, means, movement through a place, frequency and parts of the day.',
        ],
        rows: [
          ['Lo hice por ti.', 'I did it because of you.'],
          ['Pagué diez euros por el libro.', 'I paid ten euros for the book.'],
          ['Te llamo por teléfono.', "I'll call you on the phone."],
          ['Paseamos por el parque.', 'We walked through the park.'],
          ['Dos veces por semana.', 'Twice a week.'],
          ['Por la mañana.', 'In the morning.'],
        ],
      },
      {
        title: 'Side by side',
        rows: [
          ['¿Por qué lo haces?', 'Why (for what reason) do you do it?'],
          ['¿Para qué lo haces?', 'What do you do it for (with what aim)?'],
        ],
      },
      {
        title: 'Fixed expressions',
        rows: [
          ['por favor', 'please'],
          ['por fin', 'at last'],
          ['por ejemplo', 'for example'],
          ['por supuesto', 'of course'],
          ['por si acaso', 'just in case'],
          ['para siempre', 'forever'],
        ],
      },
    ],
  },
  {
    id: 'articles-gender',
    title: 'Articles and gender',
    subtitle: 'el, la, un, una',
    sections: [
      {
        title: 'The articles',
        rows: [
          ['el libro, los libros', 'the book, the books (masculine)'],
          ['la casa, las casas', 'the house, the houses (feminine)'],
          ['un libro, unos libros', 'a book, some books'],
          ['una casa, unas casas', 'a house, some houses'],
        ],
      },
      {
        title: 'Guessing the gender',
        text: [
          'Usually masculine: nouns in _-o_, _-or_ and _-aje_, days, months and languages.',
          'Usually feminine: nouns in _-a_, _-ción_, _-sión_, _-dad_ and _-tad_.',
          'Common exceptions: _la mano, la foto, la moto_ and _el día, el mapa, el problema, el idioma, el sistema_.',
        ],
      },
      {
        title: 'El agua',
        text: [
          'A feminine noun that begins with a stressed _a-_ or _ha-_ takes _el_ and _un_ in the singular, but it stays feminine.',
        ],
        rows: [
          ['el agua fría', 'the cold water'],
          ['las aguas', 'the waters'],
          ['un aula pequeña', 'a small classroom'],
        ],
      },
      {
        title: 'Where Spanish uses the article',
        text: [
          'With things in general, with the days of the week, with the time, and with parts of the body instead of “my” or “your”.',
          '_A + el_ becomes _al_, and _de + el_ becomes _del_.',
        ],
        rows: [
          ['Me gusta el café.', 'I like coffee.'],
          ['El lunes voy al médico.', "I'm going to the doctor on Monday."],
          ['Me duele la cabeza.', 'My head hurts.'],
        ],
      },
      {
        title: 'Where Spanish leaves it out',
        text: ['With professions after _ser_, unless you describe them.'],
        rows: [
          ['Es médico.', 'He is a doctor.'],
          ['Es un médico muy bueno.', 'He is a very good doctor.'],
        ],
      },
    ],
  },
  {
    id: 'pronouns',
    title: 'Object pronouns',
    subtitle: 'me, te, lo, la, le, se',
    sections: [
      {
        title: 'Direct: who or what',
        rows: [
          ['me, te', 'me, you'],
          ['lo, la', 'him or it, her or it (also usted)'],
          ['nos, os', 'us, you (plural)'],
          ['los, las', 'them (also ustedes)'],
          ['¿El pan? Lo he comprado.', "The bread? I've bought it."],
        ],
      },
      {
        title: 'Indirect: to or for whom',
        text: [
          'The same, except _le_ and _les_ for the third person. Spanish often uses the pronoun even when it also names the person.',
        ],
        rows: [
          ['Le doy el libro a Marta.', 'I give the book to Marta.'],
          ['Os he traído un regalo.', "I've brought you a present."],
        ],
      },
      {
        title: 'Reflexive: to oneself',
        rows: [
          ['me, te, se, nos, os, se', 'myself, yourself, himself…'],
          ['Me levanto a las siete.', 'I get up at seven.'],
          ['¿Cómo os llamáis?', 'What are your names?'],
        ],
      },
      {
        title: 'Two pronouns together',
        text: [
          'Indirect comes before direct. Before _lo, la, los, las_, the pronouns _le_ and _les_ become _se_.',
        ],
        rows: [
          ['Me lo dijo ayer.', 'She told me yesterday.'],
          ['Se lo doy.', 'I give it to him.'],
        ],
      },
      {
        title: 'Where they go',
        text: [
          'Before a conjugated verb, and before _no_-commands. On the end of an affirmative command.',
          'With an infinitive or a gerund, either place works.',
        ],
        rows: [
          ['No lo sé.', "I don't know."],
          ['Dámelo.', 'Give it to me.'],
          ['Lo voy a ver. / Voy a verlo.', "I'm going to see it."],
        ],
      },
      {
        title: 'Le for him',
        text: [
          'In much of Spain you will hear _le_ instead of _lo_ for a man as a direct object: _le vi ayer_. It is accepted for one man, not for things or women.',
        ],
      },
    ],
  },
  {
    id: 'gustar',
    title: 'Verbs like gustar',
    subtitle: 'me gusta, me duele, me encanta',
    sections: [
      {
        title: 'How it works',
        text: [
          'The thing you like is the subject: _me gusta el café_ is literally “coffee pleases me”.',
          'So the verb is _gusta_ for one thing or an action, and _gustan_ for several things.',
        ],
        rows: [
          ['Me gusta la playa.', 'I like the beach.'],
          ['Me gustan los gatos.', 'I like cats.'],
          ['Nos gusta bailar.', 'We like dancing.'],
        ],
      },
      {
        title: 'Who likes it',
        text: [
          'The person is an indirect pronoun: _me, te, le, nos, os, les_. Add _a_ and the person for contrast, or to say who _le_ is.',
        ],
        rows: [
          ['A Pablo le gusta leer.', 'Pablo likes reading.'],
          ['¿Os gustó la película?', 'Did you like the film?'],
          ['A mí no me gusta.', "I don't like it."],
          ['A mí también. / A mí tampoco.', 'Me too. / Me neither.'],
        ],
      },
      {
        title: 'Other verbs of this kind',
        rows: [
          ['Me encanta esta canción.', 'I love this song.'],
          ['Me duelen los pies.', 'My feet hurt.'],
          ['¿Te importa esperar?', 'Do you mind waiting?'],
          ['Nos interesa el arte.', "We're interested in art."],
          ['Me falta un euro.', "I'm one euro short."],
          ['Le quedan dos días.', 'She has two days left.'],
          ['Me apetece un helado.', 'I feel like an ice cream.'],
        ],
      },
      {
        title: 'Watch out',
        text: [
          '_Me gustas_ means “I fancy you”. To say you like someone as a person, use _caer bien_: _me caes bien_.',
        ],
      },
    ],
  },
  {
    id: 'preterite-imperfect',
    title: 'Preterite or imperfect',
    subtitle: 'What happened, or how things were',
    sections: [
      {
        title: 'Preterite: events',
        text: [
          'A finished action, seen as a whole. It answers “what happened?”',
          'It goes with _ayer, el año pasado, de repente, una vez_.',
        ],
        rows: [
          ['Ayer fui al cine.', 'I went to the cinema yesterday.'],
          ['Viví allí dos años.', 'I lived there for two years.'],
        ],
      },
      {
        title: 'Imperfect: background',
        text: [
          'Habits, descriptions and actions in progress, with no beginning or end in view. It answers “what was it like?”',
          'It goes with _siempre, todos los días, antes, mientras_.',
        ],
        rows: [
          [
            'Iba al cine todos los viernes.',
            'I went to the cinema every Friday.',
          ],
          ['La casa era enorme.', 'The house was huge.'],
        ],
      },
      {
        title: 'Both in one sentence',
        text: ['The imperfect sets the scene and the preterite interrupts it.'],
        rows: [
          ['Dormía cuando sonó el móvil.', 'I was asleep when my phone rang.'],
          [
            'Como hacía frío, cerré la ventana.',
            'As it was cold, I closed the window.',
          ],
        ],
      },
      {
        title: 'Verbs that change in English',
        rows: [
          ['sabía / supe', 'I knew / I found out'],
          ['conocía / conocí', 'I knew (a person) / I met'],
          ['quería / quise', 'I wanted to / I tried to'],
          ['no quería / no quise', "I didn't want to / I refused to"],
          ['podía / pude', 'I was able to / I managed to'],
        ],
      },
    ],
  },
  {
    id: 'gerund-participle',
    title: 'Gerund and participle',
    subtitle: 'hablando, hablado',
    sections: [
      {
        title: 'Gerund',
        text: [
          '_-ar_ becomes _-ando_, and _-er_ and _-ir_ become _-iendo_ (_-yendo_ after a vowel: _leyendo_). With _estar_, it says what is happening right now.',
          'Unlike English “-ing”, it is never a noun: “smoking is bad” is _fumar es malo_.',
        ],
        rows: [
          ['Estoy leyendo.', "I'm reading."],
          ['Sigue lloviendo.', "It's still raining."],
          ['Llevo dos años estudiando.', "I've been studying for two years."],
        ],
      },
      {
        title: 'Participle',
        text: [
          '_-ar_ becomes _-ado_, and _-er_ and _-ir_ become _-ido_. After _haber_ it never changes.',
          'As an adjective, it agrees with the noun.',
        ],
        rows: [
          ['Han abierto la tienda.', 'They have opened the shop.'],
          ['La tienda está abierta.', 'The shop is open.'],
        ],
      },
    ],
  },
];
