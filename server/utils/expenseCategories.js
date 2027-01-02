export const EXPENSE_CATEGORIES = Object.freeze([
    'Food & Dining',
    'Groceries',
    'Transport',
    'Utilities',
    'Rent & Housing',
    'Entertainment',
    'Shopping',
    'Medical',
    'Travel',
    'Subscriptions',
    'Other',
]);

export const CATEGORY_SOURCES = Object.freeze([
    'manual',
    'ai-text',
    'ai-receipt',
    'keyword',
]);

const KEYWORD_RULES = [
    {
        category: 'Food & Dining',
        keywords: [
            'swiggy', 'zomato', 'chai', 'tea', 'coffee', 'cafe', 'starbucks',
            'restaurant', 'dinner', 'lunch', 'breakfast', 'biryani', 'pizza',
            'dominos', 'mcdonald', 'kfc', 'burger', 'snacks', 'bakery', 'dhaba',
            'bar', 'pub', 'drinks', 'food', 'meal', 'canteen', 'mess', 'tiffin',
            'haldiram', 'barbeque', 'diner', 'bistro', 'sushi', 'noodles', 'momos',
        ],
    },
    {
        category: 'Groceries',
        keywords: [
            'blinkit', 'zepto', 'instamart', 'bigbasket', 'dmart', 'd-mart',
            'reliance fresh', 'jiomart', 'more supermarket', 'grocery', 'groceries',
            'vegetables', 'fruits', 'milk', 'dairy', 'supermarket', 'kirana',
            'ration', 'bread', 'eggs', 'trader joe', 'whole foods', 'walmart',
            'nature basket', 'spencer',
        ],
    },
    {
        category: 'Transport',
        keywords: [
            'uber', 'ola', 'rapido', 'metro', 'auto', 'rickshaw', 'cab', 'taxi',
            'petrol', 'diesel', 'fuel', 'gas station', 'parking', 'toll', 'fastag',
            'bus', 'local train', 'commute', 'blusmart', 'namma yatri', 'indrive',
        ],
    },
    {
        category: 'Utilities',
        keywords: [
            'electricity', 'electric', 'power bill', 'bescom', 'mseb', 'tata power',
            'adani electricity', 'torrent power', 'pg&e', 'water bill', 'gas bill',
            'lpg', 'cylinder', 'indane', 'hp gas', 'bharat gas', 'wifi', 'broadband',
            'airtel fiber', 'jiofiber', 'jio', 'act fibernet', 'internet', 'recharge',
            'mobile bill', 'postpaid', 'vodafone', 'vi ', 'bsnl', 'utility', 'utilities',
        ],
    },
    {
        category: 'Rent & Housing',
        keywords: [
            'rent', 'flat', 'apartment', 'hostel', 'pg rent', 'deposit', 'maintenance',
            'society', 'brokerage', 'housing', 'landlord', 'nobroker', 'maid', 'cook',
            'housekeeping', 'furniture', 'urban company', 'plumber', 'electrician',
        ],
    },
    {
        category: 'Travel',
        keywords: [
            'irctc', 'indigo', 'air india', 'vistara', 'spicejet', 'akasa',
            'flight', 'airline', 'train', 'makemytrip', 'goibibo', 'cleartrip',
            'yatra', 'hotel', 'airbnb', 'oyo', 'resort', 'villa', 'hostelworld',
            'redbus', 'abhibus', 'trip', 'vacation', 'airport', 'visa', 'luggage',
            'lodge', 'cabin',
        ],
    },
    {
        category: 'Entertainment',
        keywords: [
            'bookmyshow', 'movie', 'cinema', 'pvr', 'inox', 'concert', 'event',
            'ticket', 'bowling', 'arcade', 'club', 'party', 'show', 'standup',
            'match', 'ipl', 'stadium', 'amusement', 'gaming', 'playstation', 'steam',
        ],
    },
    {
        category: 'Shopping',
        keywords: [
            'amazon', 'flipkart', 'myntra', 'ajio', 'meesho', 'nykaa', 'zara',
            'h&m', 'uniqlo', 'decathlon', 'mall', 'clothes', 'shoes', 'shirt',
            'electronics', 'croma', 'vijay sales', 'apple store', 'ikea', 'shopping',
        ],
    },
    {
        category: 'Medical',
        keywords: [
            'pharmacy', 'apollo', 'medplus', '1mg', 'tata 1mg', 'pharmeasy',
            'netmeds', 'medicine', 'medical', 'doctor', 'hospital', 'clinic',
            'dentist', 'lab test', 'diagnostics', 'health', 'checkup', 'tablet',
            'consultation', 'pathology',
        ],
    },
    {
        category: 'Subscriptions',
        keywords: [
            'netflix', 'spotify', 'youtube premium', 'amazon prime', 'prime video',
            'hotstar', 'disney+', 'jiocinema', 'sonyliv', 'zee5', 'apple music',
            'icloud', 'google one', 'chatgpt', 'claude', 'notion', 'github',
            'subscription', 'membership', 'gym', 'cult.fit', 'cultfit', 'magazine',
        ],
    },
];

export function clampCategory(category) {
    if (typeof category !== 'string') return 'Other';
    const trimmed = category.trim();
    return EXPENSE_CATEGORIES.includes(trimmed) ? trimmed : 'Other';
}

export function categorizeByKeywords(text = '') {
    const hay = String(text || '').toLowerCase();
    if (!hay.trim()) {
        return {
            category: 'Other',
            confidence: 'low',
            reason: 'No description provided.',
            source: 'keyword',
        };
    }

    for (const rule of KEYWORD_RULES) {
        for (const kw of rule.keywords) {
            if (hay.includes(kw)) {
                return {
                    category: rule.category,
                    confidence: 'medium',
                    reason: `Matched keyword "${kw}".`,
                    source: 'keyword',
                };
            }
        }
    }

    return {
        category: 'Other',
        confidence: 'low',
        reason: 'No matching keyword found.',
        source: 'keyword',
    };
}
