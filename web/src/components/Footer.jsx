import React from 'react';
import { Linkedin, Twitter, Youtube } from 'lucide-react';
import { Link } from 'react-router-dom';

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
                            <li><button type="button" className="hover:text-white text-left">Contact Us</button></li>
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
                            {/* FIX: Changed from <a> to <button> for non-navigating placeholders */ }
                            <button type="button" aria-label="Twitter (placeholder)" className="hover:text-white"><Twitter aria-hidden="true" /></button>
                            <button type="button" aria-label="LinkedIn (placeholder)" className="hover:text-white"><Linkedin aria-hidden="true" /></button>
                            <button type="button" aria-label="YouTube (placeholder)" className="hover:text-white"><Youtube aria-hidden="true" /></button>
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