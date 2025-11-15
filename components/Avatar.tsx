import React from 'react';
import type { AppUser } from '../types';

interface AvatarProps {
  user: AppUser | { email: string | null; photoURL: string | null | undefined };
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const Avatar: React.FC<AvatarProps> = ({ user, size = 'md', className }) => {
  const getInitial = () => {
    return user?.email?.charAt(0).toUpperCase() || '?';
  };

  const sizeClasses = {
    sm: 'w-8 h-8 text-sm',
    md: 'w-10 h-10 text-base',
    lg: 'w-24 h-24 text-4xl',
  };
  
  const colorClasses = [
      'bg-blue-500', 'bg-green-500', 'bg-red-500', 'bg-yellow-500', 'bg-indigo-500', 'bg-purple-500', 'bg-pink-500', 'bg-teal-500'
  ];
  const color = user?.email ? colorClasses[user.email.charCodeAt(0) % colorClasses.length] : 'bg-gray-500';

  return (
    <div className={`rounded-full flex items-center justify-center shrink-0 ${sizeClasses[size]} ${className}`}>
      {user?.photoURL ? (
        <img
          src={user.photoURL}
          alt={user.email || 'User Avatar'}
          className="w-full h-full rounded-full object-cover"
        />
      ) : (
        <div className={`w-full h-full rounded-full flex items-center justify-center text-white font-bold ${color}`}>
          {getInitial()}
        </div>
      )}
    </div>
  );
};

export default Avatar;
