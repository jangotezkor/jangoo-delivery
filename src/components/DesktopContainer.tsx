import React from 'react';
import { useApp } from '../context/AppContext';

interface DesktopContainerProps {
  children: React.ReactNode;
}

const getFontFamily = (font?: string) => {
  const f = (font || '').toLowerCase();
  if (f.includes('outfit')) return "'Outfit', sans-serif";
  if (f.includes('inter')) return "'Inter', sans-serif";
  if (f.includes('poppins')) return "'Poppins', 'Outfit', sans-serif";
  if (f.includes('rubik')) return "'Rubik', 'Inter', sans-serif";
  if (f.includes('jakarta')) return "'Plus Jakarta Sans', 'Inter', sans-serif";
  return "'Inter', sans-serif";
};

export const DesktopContainer: React.FC<DesktopContainerProps> = ({ children }) => {
  const { theme, appSettings } = useApp();

  const fontStyle = {
    fontFamily: getFontFamily(appSettings.fontFamily)
  };

  return (
    <div 
      style={fontStyle}
      className={`min-h-screen transition-colors duration-300 ${
        theme === 'dark' 
          ? 'dark bg-[#18191A] text-[#E4E6EA]' 
          : 'bg-gray-50 text-gray-900'
      } flex justify-center items-start antialiased`}
    >
      {/* Fully Responsive Layout: 100% width on mobile, up to max-w-7xl beautifully centered on PC */}
      <div className="w-full max-w-7xl min-h-screen transition-colors duration-300 relative flex flex-col sm:px-3 md:px-6 lg:px-8">
        {/* App Contents */}
        <div className="flex-1 flex flex-col relative w-full">
          {children}
        </div>
      </div>
    </div>
  );
};
