// The small set of line icons the phone layout uses. Drawn here so nothing is
// fetched and they take the colour of the text around them.
type P = { className?: string };
const base = (className = 'h-6 w-6') => ({ className, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true });

export const IconToday = ({ className }: P) => (<svg {...base(className)}><rect x="3.5" y="5" width="17" height="15.5" rx="3" /><path d="M3.5 10h17M8 3v4M16 3v4" /><path d="m9 15 2 2 4-4" /></svg>);
export const IconFollowUp = ({ className }: P) => (<svg {...base(className)}><path d="M4 6.5A2.5 2.5 0 0 1 6.5 4h11A2.5 2.5 0 0 1 20 6.5v8a2.5 2.5 0 0 1-2.5 2.5H12l-4.5 3.5V17h-1A2.5 2.5 0 0 1 4 14.5z" /><path d="M8.5 9h7M8.5 12.5h4.5" /></svg>);
export const IconFamily = ({ className }: P) => (<svg {...base(className)}><path d="m3.5 11 8.5-7 8.5 7" /><path d="M5.5 9.5V19a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V9.5" /><path d="M12 17.5s-3-1.8-3-3.9a1.7 1.7 0 0 1 3-1 1.7 1.7 0 0 1 3 1c0 2.1-3 3.9-3 3.9z" /></svg>);
export const IconChurch = ({ className }: P) => (<svg {...base(className)}><path d="M12 2.5v5M10 4.5h4" /><path d="m7 11 5-3.5 5 3.5v9.5H7z" /><path d="M7 14.5 3.5 16.5v4.5H7M17 14.5l3.5 2v4.5H17" /><path d="M10.5 21v-3.5a1.5 1.5 0 0 1 3 0V21" /></svg>);
export const IconMore = ({ className }: P) => (<svg {...base(className)}><circle cx="5.5" cy="12" r="1.2" fill="currentColor" /><circle cx="12" cy="12" r="1.2" fill="currentColor" /><circle cx="18.5" cy="12" r="1.2" fill="currentColor" /></svg>);
export const IconSearch = ({ className }: P) => (<svg {...base(className)}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>);
export const IconBack = ({ className }: P) => (<svg {...base(className)}><path d="m14.5 5-7 7 7 7" /></svg>);
export const IconChevron = ({ className = 'h-4 w-4' }: P) => (<svg {...base(className)}><path d="m9 5 7 7-7 7" /></svg>);
export const IconPhone = ({ className }: P) => (<svg {...base(className)}><path d="M6.5 3.5h3l1.5 4-2 1.5a11 11 0 0 0 6 6l1.5-2 4 1.5v3a2 2 0 0 1-2.2 2A16.5 16.5 0 0 1 4.5 5.7a2 2 0 0 1 2-2.2z" /></svg>);
export const IconMessage = ({ className }: P) => (<svg {...base(className)}><path d="M12 4c4.7 0 8.5 3.1 8.5 7s-3.8 7-8.5 7c-.9 0-1.8-.1-2.6-.3L5 20l.9-3.6C4.4 15.1 3.5 13.2 3.5 11c0-3.9 3.8-7 8.5-7z" /></svg>);
export const IconMail = ({ className }: P) => (<svg {...base(className)}><rect x="3.5" y="5.5" width="17" height="13" rx="2.5" /><path d="m4.5 7.5 7.5 5.5 7.5-5.5" /></svg>);
export const IconPin = ({ className }: P) => (<svg {...base(className)}><path d="M12 21s6.5-5.6 6.5-10.5a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21z" /><circle cx="12" cy="10.5" r="2.3" /></svg>);
export const IconPlus = ({ className }: P) => (<svg {...base(className)}><path d="M12 5v14M5 12h14" /></svg>);
export const IconRefresh = ({ className }: P) => (<svg {...base(className)}><path d="M19.5 12a7.5 7.5 0 1 1-2.2-5.3" /><path d="M19.5 4.5v4h-4" /></svg>);
export const IconPeople = ({ className }: P) => (<svg {...base(className)}><circle cx="9" cy="8.5" r="3.2" /><path d="M3 19.5c.5-3.2 2.9-5 6-5s5.5 1.8 6 5" /><path d="M15.5 5.7a3.2 3.2 0 0 1 0 5.6M17.5 14.8c1.9.6 3.2 2.2 3.5 4.7" /></svg>);
export const IconMap = ({ className }: P) => (<svg {...base(className)}><path d="m3.5 6.5 5.5-2 6 2 5.5-2v13l-5.5 2-6-2-5.5 2z" /><path d="M9 4.5v13M15 6.5v13" /></svg>);
export const IconInbox = ({ className }: P) => (<svg {...base(className)}><path d="M4 13.5 6.2 5.8A1.5 1.5 0 0 1 7.6 4.7h8.8a1.5 1.5 0 0 1 1.4 1.1L20 13.5" /><path d="M4 13.5h4.5a3.5 3.5 0 0 0 7 0H20v4a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2z" /></svg>);
export const IconCheckList = ({ className }: P) => (<svg {...base(className)}><path d="m4 6.5 1.5 1.5L8 5.5M4 12.5l1.5 1.5L8 11.5M4 18.5l1.5 1.5L8 17.5M11.5 7h8.5M11.5 13h8.5M11.5 19h8.5" /></svg>);
export const IconArchive = ({ className }: P) => (<svg {...base(className)}><rect x="3.5" y="4.5" width="17" height="4.5" rx="1.2" /><path d="M5 9v9a1.5 1.5 0 0 0 1.5 1.5h11A1.5 1.5 0 0 0 19 18V9M10 13h4" /></svg>);
export const IconShield = ({ className }: P) => (<svg {...base(className)}><path d="M12 3.5 5 6v5.5c0 4.3 2.9 7.6 7 9 4.1-1.4 7-4.7 7-9V6z" /></svg>);
export const IconClock = ({ className }: P) => (<svg {...base(className)}><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>);
export const IconChart = ({ className }: P) => (<svg {...base(className)}><path d="M4 20V4M4 20h16M8 16v-4M12 16V8M16 16v-6" /></svg>);
export const IconChat = ({ className }: P) => (<svg {...base(className)}><path d="M5 5.5h14a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-6L8.5 21v-3.5H5A1.5 1.5 0 0 1 3.5 16V7A1.5 1.5 0 0 1 5 5.5z" /><path d="M12 9v3.5M12 15v.1" /></svg>);
export const IconKey = ({ className }: P) => (<svg {...base(className)}><circle cx="8" cy="15" r="4" /><path d="m11 12 8.5-8.5M16 7l2.5 2.5" /></svg>);
export const IconOut = ({ className }: P) => (<svg {...base(className)}><path d="M10 4.5H6.5A1.5 1.5 0 0 0 5 6v12a1.5 1.5 0 0 0 1.5 1.5H10M15 8l4 4-4 4M19 12H9.5" /></svg>);
export const IconSort = ({ className = 'h-4 w-4' }: P) => (<svg {...base(className)}><path d="M7 5v14M7 19l-3-3M7 5l3 3M17 19V5M17 5l-3 3M17 19l3-3" /></svg>);
export const IconX = ({ className }: P) => (<svg {...base(className)}><path d="m6 6 12 12M18 6 6 18" /></svg>);
export const IconShare = ({ className }: P) => (<svg {...base(className)}><path d="M12 15V3.5M8 7l4-4 4 4" /><path d="M7.5 10.5H6A1.5 1.5 0 0 0 4.5 12v7A1.5 1.5 0 0 0 6 20.5h12a1.5 1.5 0 0 0 1.5-1.5v-7a1.5 1.5 0 0 0-1.5-1.5h-1.5" /></svg>);
export const IconGlobe = ({ className }: P) => (<svg {...base(className)}><circle cx="12" cy="12" r="8.5" /><path d="M3.5 12h17M12 3.5c2.5 2.7 2.5 14.3 0 17M12 3.5c-2.5 2.7-2.5 14.3 0 17" /></svg>);
export const IconLayers = ({ className }: P) => (<svg {...base(className)}><path d="m12 4 8.5 4.5L12 13 3.5 8.5z" /><path d="m3.5 12.5 8.5 4.5 8.5-4.5M3.5 16.5 12 21l8.5-4.5" /></svg>);
