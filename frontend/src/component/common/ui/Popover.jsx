import React, { Fragment } from 'react';
import { Popover as HeadlessPopover, Transition } from '@headlessui/react';

export const Popover = ({
  trigger,
  children,
  placement = 'bottom-start',
  className = '',
}) => {
  const placementStyles = {
    'bottom-start': 'left-0 mt-2 origin-top-left',
    'bottom-end': 'right-0 mt-2 origin-top-right',
    'bottom-center': 'left-1/2 -translate-x-1/2 mt-2 origin-top',
    'top-start': 'left-0 bottom-full mb-2 origin-bottom-left',
    'top-end': 'right-0 bottom-full mb-2 origin-bottom-right',
  };

  return (
    <HeadlessPopover className="relative inline-block text-left">
      {({ open }) => (
        <>
          <HeadlessPopover.Button as={Fragment}>
            {typeof trigger === 'function' ? trigger({ open }) : trigger}
          </HeadlessPopover.Button>

          <Transition
            as={Fragment}
            enter="transition ease-out duration-150"
            enterFrom="transform opacity-0 scale-95"
            enterTo="transform opacity-100 scale-100"
            leave="transition ease-in duration-100"
            leaveFrom="transform opacity-100 scale-100"
            leaveTo="transform opacity-0 scale-95"
          >
            <HeadlessPopover.Panel
              className={`
                absolute z-50 rounded-2xl bg-surface border border-line/70 shadow-pop overflow-hidden
                ${placementStyles[placement] || placementStyles['bottom-start']}
                ${className}
              `}
            >
              {/* Institutional Roofline Strip */}
              <div className="h-[2px] w-full bg-gradient-to-r from-primary via-primary-light to-secondary shrink-0" />
              <div>{children}</div>
            </HeadlessPopover.Panel>
          </Transition>
        </>
      )}
    </HeadlessPopover>
  );
};

export default Popover;
