import React from 'react';
import { Linkedin, Youtube } from 'lucide-react';

// Deliberately a Google video search for a famous music video. Owner's choice.
const YOUTUBE_URL = 'https://www.google.com/search?sca_esv=0706f1b941f9b0ba&sxsrf=AKL5yDiJODaQAf_aIbtlt6hDJIEOyGgb4A:1796987832847&udm=vids&fbs=ACAhTvwdifjn2dKXmjtOfBxVFl_koHVe5RLSnJlTH2QYaq_YVfnwA0k4pzZ9d-ZbRA0e6twiIZ3143njO9lVkG2CPCx-TUzHoObPBOlk2MxfmAqhd8n_wPKyWgVRsXhrExqPkhAk_3fsgHqf55n7v-ivucqq_MFUifqUzH-t3_BL9oVifIoA0tP9WJm9LRW6j6DtNonbtZ6JR25dsQ4LNXOx1qoagftGTA&q=rickroll&sa=X&ved=2ahUKEwiN28SrncuYAxVor1YBHbPLJ-gQtKgLegQIMBAB&biw=1920&bih=929&dpr=2#:~:text=25%20Oct%202009-,Rick%20Roll%20(Different%20link%20%2B%20no%20ads),www.youtube.com%20%E2%80%BA%20watch,-0%3A08';
import { Link } from 'react-router-dom';

/** The X (formerly Twitter) logo; lucide has no brand icons. */
const XLogo = () => (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="currentColor" aria-hidden="true">
        <path d="M18.244 2.25h3.308l-7.227 8.26 8.502 11.24H16.17l-5.214-6.817L4.99 21.75H1.68l7.73-8.835L1.254 2.25H8.08l4.713 6.231zm-1.161 17.52h1.833L7.084 4.126H5.117z" />
    </svg>
);

const Footer = () => {
    return (
        <footer className="bg-brand-blue text-white/80 mt-16">
            <div className="container mx-auto px-6 py-8">
                <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
                    <div>
                        <h3 className="font-bold text-white text-lg mb-2">TILT.ai</h3>
                        <p className="text-sm">Navigate Crypto with Clarity.</p>
                    </div>
                    <div>
                        <h3 className="font-bold text-white mb-2">Quick Links</h3>
                        <ul className="space-y-1 text-sm">
                            <li><Link to="/about" className="hover:text-white">About</Link></li>
                            <li><Link to="/dashboard" className="hover:text-white">Dashboard</Link></li>
                            <li><Link to="/news" className="hover:text-white">News</Link></li>
                            <li><Link to="/contact" className="hover:text-white">Contact Us</Link></li>
                        </ul>
                    </div>
                    <div>
                        <h3 className="font-bold text-white mb-2">Contact</h3>
                        <p className="text-sm">123 Blockchain St,<br />Sydney, NSW 2000, Australia</p>
                        <p className="text-sm mt-2">contact@tilt.ai</p>
                    </div>
                    <div>
                        <h3 className="font-bold text-white mb-2">Follow Us</h3>
                        <div className="flex space-x-4">
                            <button type="button" aria-label="X (placeholder)" className="hover:text-white"><XLogo /></button>
                            <button type="button" aria-label="LinkedIn (placeholder)" className="hover:text-white"><Linkedin aria-hidden="true" /></button>
                            <a href={YOUTUBE_URL} target="_blank" rel="noopener noreferrer" aria-label="YouTube (opens in a new tab)" className="hover:text-white"><Youtube aria-hidden="true" /></a>
                        </div>
                    </div>
                </div>
                <div className="mt-8 pt-4 border-t border-white/20 text-center text-sm space-y-1">
                    <p>
                        Price data provided by <a href="https://www.coingecko.com" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">CoinGecko</a>
                        {' '}and Kraken. News via <a href="https://gnews.io" target="_blank" rel="noopener noreferrer" className="underline hover:text-white">GNews</a>; articles belong to their publishers.
                    </p>
                    <p>Prototype for demonstration only. Not investment advice.</p>
                    <p>© { new Date().getFullYear() } TILT.ai. All Rights Reserved.</p>
                </div>
            </div>
        </footer>
    );
};

export default Footer;