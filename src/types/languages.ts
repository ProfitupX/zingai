export interface LanguagePreset {
  id: string;
  label: string;
  nativeRegion: string;
  exampleRomanized: string;
  promptHint: string;
}

export const MAJOR_LANGUAGE_PRESETS: LanguagePreset[] = [
  {
    id: 'tanglish',
    label: 'Tanglish (Tamil + English)',
    nativeRegion: 'Tamil Nadu / Global Tamil',
    exampleRomanized: 'Scripting thaan unga content-a hold pannudha? Indha video ungaluku thaan!',
    promptHint:
      'Use natural spoken Tamil written in English letters mixed with English punch words (thaan, unga, namma, ippo, pannudha, irukku, aana, epdi, solren, paaru, pannunga).',
  },
  {
    id: 'hinglish',
    label: 'Hinglish (Hindi + English)',
    nativeRegion: 'India / Hindi',
    exampleRomanized: 'Agar scripting aapke content ko rok rahi hai, toh yeh video aapke liye hai!',
    promptHint:
      'Use crisp modern Hinglish written in English letters (bhai, yaar, matlab, kaise, dekho, bilkul, sabse, aise, karlo, samjhe).',
  },
  {
    id: 'teluglish',
    label: 'Teluglish (Telugu + English)',
    nativeRegion: 'AP / Telangana',
    exampleRomanized: 'Meeru scripting valla slow avtunnara? Ee video meekosame!',
    promptHint:
      'Use natural conversational Teluglish written in English script (meeru, manam, ipudu, ela, undi, cheyandi, chudandi, kani, kosam).',
  },
  {
    id: 'manglish',
    label: 'Manglish (Malayalam + English)',
    nativeRegion: 'Kerala',
    exampleRomanized: 'Ningalude content-ine scripting hold cheyyunnundo? Ee video ningalkkullathaanu!',
    promptHint:
      'Use natural Manglish written in English script (ningal, nammal, ippo, enthu, cheyyam, nokku, pakshe, adipoli, aano).',
  },
  {
    id: 'kanglish',
    label: 'Kanglish (Kannada + English)',
    nativeRegion: 'Karnataka',
    exampleRomanized: 'Nimma content growth-na scripting stop maadtidya? Ee video nimage!',
    promptHint:
      'Use natural Kanglish written in English script (nimma, namma, eega, hege, maadi, nodi, aadre, tumba, ide).',
  },
  {
    id: 'benglish',
    label: 'Benglish (Bengali + English)',
    nativeRegion: 'West Bengal / Bangladesh',
    exampleRomanized: 'Scripting ki tomar content-ke atke rakhche? Tahole ei video tomar jonno!',
    promptHint:
      'Use natural Benglish written in English script (tomar, amar, ekhon, ki kore, dekho, kintu, darun, hochhe).',
  },
  {
    id: 'marathish',
    label: 'Marathish (Marathi + English)',
    nativeRegion: 'Maharashtra',
    exampleRomanized: 'Tumcha content scripting mule thambtoy ka? Tar ha video tumchyasathi aahe!',
    promptHint:
      'Use natural Marathish written in English script (tumcha, aapan, aata, kasa, bagha, pan, khup, kara).',
  },
  {
    id: 'punjablish',
    label: 'Punjablish (Punjabi + English)',
    nativeRegion: 'Punjab / Global',
    exampleRomanized: 'Je scripting tuhade content nu rok rahi hai, taan eh video tuhade layi hai!',
    promptHint:
      'Use energetic Punjablish written in English script (tuhada, sadda, hun, kiwen, dekho, par, bahut, karo, veere).',
  },
  {
    id: 'arabiglish',
    label: 'Arabiglish / Arabizi (Arabic + English)',
    nativeRegion: 'Middle East / MENA',
    exampleRomanized: 'Law el scripting howa elli wa2ef el content bta3ak, el video da leek!',
    promptHint:
      'Use natural spoken Arabic written in Latin/Arabizi script mixed with English creator keywords (yaani, wallah, yalla, keef, lazim, hala, shouf, bta3ak, mumtaz).',
  },
  {
    id: 'franglais',
    label: 'Franglais (French + English)',
    nativeRegion: 'France / Francophone',
    exampleRomanized: 'Si le scripting bloque ton content, cette video est exactement pour toi!',
    promptHint:
      'Use natural French/Franglais conversational creator style (voila, vraiment, genre, du coup, incroyable, regarde, partage).',
  },
  {
    id: 'spanglish',
    label: 'Spanglish (Spanish + English)',
    nativeRegion: 'LATAM / Spain / US',
    exampleRomanized: 'Si el scripting esta frenando tu content, este video es para ti!',
    promptHint:
      'Use natural modern Spanglish creator style (mira, entonces, literalmente, brutal, dale, comparte, ahora).',
  },
  {
    id: 'taglish',
    label: 'Taglish (Tagalog + English)',
    nativeRegion: 'Philippines',
    exampleRomanized: 'Kung scripting ang pumipigil sa content mo, para sa iyo ang video na ito!',
    promptHint:
      'Use natural Taglish conversational style (grabe, talaga, sobrang, ganito, tingnan, tara, diba).',
  },
  {
    id: 'malaylish',
    label: 'Malaylish / Manglish MY (Malay + English)',
    nativeRegion: 'Malaysia / Singapore',
    exampleRomanized: 'Kalau scripting yang hold content kau, video ni memang untuk kau!',
    promptHint:
      'Use natural conversational Malaylish / Singlish creator style (memang, macam, tengok, jom, betul, padu, gila).',
  },
  {
    id: 'koreanlish',
    label: 'Koreanlish (Korean Romaji + English)',
    nativeRegion: 'South Korea / Global',
    exampleRomanized: 'Scripting ttaemune content-ga makhyeotdamyeon, i video-ga jeongdab-iyeyo!',
    promptHint:
      'Use natural Korean Romanized + English creator mix (jinjja, daebak, yeogi, jigeum, bwayo, geuraeseo, chingu).',
  },
  {
    id: 'japanlish',
    label: 'Japanlish (Japanese Romaji + English)',
    nativeRegion: 'Japan / Global',
    exampleRomanized: 'Moshi scripting ga content wo tometeiru nara, kono video ga saikou desu!',
    promptHint:
      'Use natural Japanese Romaji + English creator mix (majide, sugoku, ima, mite, dakara, yappari, saikou).',
  },
  {
    id: 'english',
    label: 'English (Clean Viral Creator)',
    nativeRegion: 'Global English',
    exampleRomanized: 'If scripting is holding your content back, this breakdown is for you.',
    promptHint:
      'Use crisp, punchy, high-retention creator English matching the exact spoken words cleanly.',
  },
];

export function resolveLanguagePreset(
  languageId: string,
  customLanguageName?: string
): LanguagePreset {
  if (languageId === 'custom' && customLanguageName?.trim()) {
    const clean = customLanguageName.trim();
    return {
      id: 'custom',
      label: `${clean} (Romanized + English)`,
      nativeRegion: 'Custom Global Language',
      exampleRomanized: `Natural ${clean} written in English letters mixed with English keywords`,
      promptHint: `Write all captions in natural conversational ${clean} (transliterated phonetically into clean English/Latin script so anyone reading English letters can pronounce it naturally, mixed with English creator buzzwords where natural).`,
    };
  }
  return (
    MAJOR_LANGUAGE_PRESETS.find((l) => l.id === languageId) || MAJOR_LANGUAGE_PRESETS[0]
  );
}
