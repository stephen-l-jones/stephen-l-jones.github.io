const tagNames = [
    'Customer',
    'Product',
    'Finance',
    'Operations',
    'Partner',
    'Competitor',
    'Environment'
];

// Used in page titles ("Article title | Stephen Jones") and social previews.
const siteName = 'Stephen Jones';
const siteOrigin = 'https://stephen-l-jones.github.io';

const emptyNavPage: NavPage = {
    slug: '' as string,
    folder: '' as string,
    strap: '' as string,
    title: '' as string,
    subtitle: '' as string,
    iref: '' as string
};

const markdownWidth = { min: 320, max: 640 };

export { tagNames, emptyNavPage, markdownWidth, siteName, siteOrigin };