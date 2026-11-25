import React from 'react';
import { motion } from 'framer-motion';
import { ShieldCheck, Scan, UserCheck, QrCode } from 'lucide-react';
import Badge from '../common/ui/Badge';
import Button from '../common/ui/Button';
import { cardEnter } from '../../utils/motion';

export default function DigitalPassportCard({
  profile,
  studentName,
  firstName,
  rollNo,
  branch,
  section,
  semester,
  onShowPass,
}) {
  const isFaceActive = Boolean(
    profile?.isFaceRegistered ||
      profile?.faceRegistered ||
      (profile?.faceDescriptor && profile.faceDescriptor.length > 0)
  );

  return (
    <motion.div
      initial={cardEnter.initial}
      animate={cardEnter.animate}
      transition={cardEnter.transition}
      className="lg:col-span-5 rounded-2xl bg-surface border border-line/70 p-6 shadow-card space-y-5 relative overflow-hidden flex flex-col justify-between"
    >
      <div className="absolute -right-8 -bottom-8 w-36 h-36 rounded-full bg-primary/5 pointer-events-none blur-2xl" />

      <div className="space-y-5 relative z-10">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="w-2 h-2 rounded-full bg-status-success-text" />
            <span className="text-xs font-bold uppercase tracking-wider text-ink-muted">
              Student ID
            </span>
          </div>
          <Badge tone={isFaceActive ? 'success' : 'warning'} size="sm">
            {isFaceActive ? 'Face ID Active' : 'Biometrics Pending'}
          </Badge>
        </div>

        <div className="flex items-center gap-4">
          <div className="relative shrink-0">
            {profile?.faceImageUrl || profile?.profilePicture || profile?.avatar ? (
              <img
                src={profile?.faceImageUrl || profile?.profilePicture || profile?.avatar}
                alt={studentName}
                className="w-16 h-16 rounded-2xl object-cover border border-line/80 shadow-xs"
              />
            ) : (
              <div className="w-16 h-16 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary font-black text-xl shadow-xs">
                {firstName.charAt(0)}
              </div>
            )}
            <div className="absolute -bottom-1 -right-1 p-1 bg-surface rounded-full shadow-2xs border border-line">
              <ShieldCheck className="w-3.5 h-3.5 text-status-success-text" />
            </div>
          </div>

          <div className="min-w-0 flex-1">
            <h3 className="text-base font-bold text-ink truncate leading-tight">
              {studentName}
            </h3>
            <p className="text-xs font-mono font-bold text-primary truncate mt-0.5">
              Roll: {rollNo}
            </p>
            <p className="text-xs text-ink-soft truncate mt-0.5">
              {branch} • Sec {section} • Sem {semester}
            </p>
          </div>
        </div>

        <div className="pt-3 border-t border-line/50 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <Scan className="w-4 h-4 text-primary" />
            <span className="text-ink-muted">Turnstile Verification</span>
          </div>
          <span className="font-semibold text-ink flex items-center gap-1">
            <UserCheck className="w-3.5 h-3.5 text-status-success-text" />
            Verified
          </span>
        </div>
      </div>

      <div className="pt-2 relative z-10">
        <Button
          variant="primary"
          size="sm"
          className="w-full justify-center shadow-xs"
          leftIcon={QrCode}
          onClick={onShowPass}
        >
          Show Turnstile Fast-Pass
        </Button>
      </div>
    </motion.div>
  );
}
