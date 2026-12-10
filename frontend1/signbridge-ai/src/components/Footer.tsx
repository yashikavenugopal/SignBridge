import React from 'react';
import { Link } from 'react-router-dom';
import { IMAGES } from '../assets/images';

export const Footer: React.FC = () => {
  return (
    <footer className="bg-[#08080A] border-t border-white/[0.08] text-[#A19FA8]">
      <div className="max-w-7xl mx-auto px-5 sm:px-8 lg:px-10 py-14">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-10 pb-12 border-b border-white/[0.08]">
          <div className="md:col-span-5 space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-full border border-white/15 bg-[#141417] flex items-center justify-center overflow-hidden">
                <img
                  src={IMAGES.logo}
                  alt="SignBridge AI"
                  className="w-5 h-5 object-contain"
                  referrerPolicy="no-referrer"
                />
              </div>
              <span className="font-display text-lg font-semibold tracking-tight text-[#F5F4F0]">
                SignBridge AI
              </span>
            </div>
            <p className="text-sm leading-relaxed text-[#A19FA8] max-w-sm">
              An architectural assistive communication platform crafted for Deaf and Hard-of-Hearing independence — uniting real-time gesture vision, speech synthesis, and spatial perception.
            </p>
          </div>

          <div className="md:col-span-4 space-y-3">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4A874]">
              Platform Modules
            </h3>
            <ul className="grid grid-cols-2 gap-y-2 gap-x-4 text-xs">
              <li>
                <Link to="/translator" className="hover:text-[#F5F4F0] transition-colors">
                  Sign Translator
                </Link>
              </li>
              <li>
                <Link to="/sign-trainer" className="hover:text-[#F5F4F0] transition-colors">
                  Sign Trainer
                </Link>
              </li>
              <li>
                <Link to="/conversation" className="hover:text-[#F5F4F0] transition-colors">
                  Conversation
                </Link>
              </li>
              <li>
                <Link to="/vision" className="hover:text-[#F5F4F0] transition-colors">
                  Vision Assistant
                </Link>
              </li>
              <li>
                <Link to="/emergency" className="hover:text-red-300 transition-colors">
                  Emergency SOS
                </Link>
              </li>
              <li>
                <Link to="/dashboard" className="hover:text-[#F5F4F0] transition-colors">
                  Accessibility Hub
                </Link>
              </li>
            </ul>
          </div>

          <div className="md:col-span-3 space-y-3">
            <h3 className="font-mono text-[10px] uppercase tracking-[0.2em] text-[#D4A874]">
              AI Architecture
            </h3>
            <ul className="space-y-1.5 text-xs font-mono text-[#A19FA8]">
              <li>MediaPipe 21-Point Hands</li>
              <li>Hugging Face ResNet18</li>
              <li>Scikit-Learn RandomForest</li>
              <li>Google Gemini Vision</li>
            </ul>
          </div>
        </div>

        <div className="pt-8 flex flex-col sm:flex-row items-center justify-between gap-4 font-mono text-[11px] tracking-wider text-[#A19FA8]/70">
          <p>SignBridge AI — Designed for Human Connection &amp; Accessibility</p>
          <p>React • MediaPipe • PyTorch • Gemini Vision</p>
        </div>
      </div>
    </footer>
  );
};
