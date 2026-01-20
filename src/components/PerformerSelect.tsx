import React, { useState, useEffect, useRef } from 'react';
import { ChevronDown, Search } from 'lucide-react';
import storageService from '../services/storageService';

interface PerformerSelectProps {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  className?: string;
  onMouseDown?: (e: React.MouseEvent) => void;
  onClick?: (e: React.MouseEvent) => void;
}

const PerformerSelect: React.FC<PerformerSelectProps> = ({
  value,
  onChange,
  placeholder = "Add performer...",
  className = "",
  onMouseDown,
  onClick
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [performers, setPerformers] = useState<string[]>([]);
  const [filteredPerformers, setFilteredPerformers] = useState<string[]>([]);
  const [inputValue, setInputValue] = useState(value);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [dropdownPosition, setDropdownPosition] = useState<'bottom' | 'top'>('bottom');

  const inputRef = useRef<HTMLInputElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Load all performers on component mount
  useEffect(() => {
    loadPerformers();
  }, []);

  // Update input value when external value changes
  useEffect(() => {
    setInputValue(value);
  }, [value]);

  // Filter performers based on input
  useEffect(() => {
    if (inputValue.trim()) {
      const filtered = performers.filter(performer =>
        performer.toLowerCase().includes(inputValue.toLowerCase())
      );
      setFilteredPerformers(filtered);
    } else {
      setFilteredPerformers(performers);
    }
    setHighlightedIndex(-1);
  }, [inputValue, performers]);

  const loadPerformers = async () => {
    try {

      // Ensure storage service is initialized
      await storageService.init();

      const allPerformers = await storageService.getAllPerformers();
      setPerformers(allPerformers);
      setFilteredPerformers(allPerformers);
    } catch (error) {
      console.error('PerformerSelect: Error loading performers:', error);
      // Set empty array as fallback
      setPerformers([]);
      setFilteredPerformers([]);
    }
  };

  const calculateDropdownPosition = () => {
    if (!inputRef.current) return;

    const inputRect = inputRef.current.getBoundingClientRect();
    const viewportHeight = window.innerHeight;
    const dropdownHeight = 200; // Fixed height we'll set for dropdown

    const spaceBelow = viewportHeight - inputRect.bottom;
    const spaceAbove = inputRect.top;

    // If there's enough space below, use bottom position
    // Otherwise, if there's more space above, use top position
    if (spaceBelow >= dropdownHeight || spaceBelow >= spaceAbove) {
      setDropdownPosition('bottom');
    } else {
      setDropdownPosition('top');
    }
  };

  const handleInputFocus = () => {
    calculateDropdownPosition();
    setIsOpen(true);
  };

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const newValue = e.target.value;
    setInputValue(newValue);
    onChange(newValue);
    if (!isOpen) {
      calculateDropdownPosition();
    }
    setIsOpen(true);
  };

  const handlePerformerSelect = async (performer: string) => {
    setInputValue(performer);
    onChange(performer);
    setIsOpen(false);
    inputRef.current?.blur();
    
    // If it's a new performer, refresh the list
    if (!performers.includes(performer)) {
      await loadPerformers();
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'Enter') {
        calculateDropdownPosition();
        setIsOpen(true);
        return;
      }
    }

    switch (e.key) {
      case 'ArrowDown':
        e.preventDefault();
        setHighlightedIndex(prev => 
          prev < filteredPerformers.length - 1 ? prev + 1 : 0
        );
        break;
      case 'ArrowUp':
        e.preventDefault();
        setHighlightedIndex(prev => 
          prev > 0 ? prev - 1 : filteredPerformers.length - 1
        );
        break;
      case 'Enter':
        e.preventDefault();
        if (highlightedIndex >= 0) {
          handlePerformerSelect(filteredPerformers[highlightedIndex]);
        } else if (inputValue.trim()) {
          // Allow adding new performer by pressing Enter
          const newPerformer = inputValue.trim();
          onChange(newPerformer);
          setIsOpen(false);
          inputRef.current?.blur();
          
          // Refresh the list if it's a new performer
          if (!performers.includes(newPerformer)) {
            setTimeout(() => loadPerformers(), 500); // Small delay to let the save complete
          }
        }
        break;
      case 'Escape':
        setIsOpen(false);
        inputRef.current?.blur();
        break;
    }
  };

  const handleClickOutside = (e: MouseEvent) => {
    if (
      dropdownRef.current && 
      !dropdownRef.current.contains(e.target as Node) &&
      !inputRef.current?.contains(e.target as Node)
    ) {
      setIsOpen(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    } else {
      document.removeEventListener('mousedown', handleClickOutside);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen]);

  const handleInputMouseDown = (e: React.MouseEvent) => {
    if (onMouseDown) {
      onMouseDown(e);
    }
  };

  const handleInputClick = (e: React.MouseEvent) => {
    if (onClick) {
      onClick(e);
    }
    calculateDropdownPosition();
    setIsOpen(true);
  };

  return (
    <div className="relative">
      <div className="relative">
        <input
          ref={inputRef}
          type="text"
          value={inputValue}
          onChange={handleInputChange}
          onFocus={handleInputFocus}
          onKeyDown={handleKeyDown}
          onMouseDown={handleInputMouseDown}
          onClick={handleInputClick}
          placeholder={placeholder}
          className={`w-full pr-8 ${className}`}
        />
        <div className="absolute right-2 top-1/2 transform -translate-y-1/2 pointer-events-none">
          <ChevronDown className="h-4 w-4 text-muted-foreground" />
        </div>
      </div>

      {isOpen && (
        <div
          ref={dropdownRef}
          className={`absolute left-0 right-0 z-50 bg-background border border-border rounded-md shadow-lg h-48 overflow-y-auto ${
            dropdownPosition === 'bottom'
              ? 'top-full mt-1'
              : 'bottom-full mb-1'
          }`}
        >
          {filteredPerformers.length > 0 ? (
            <>
              {filteredPerformers.map((performer, index) => (
                <div
                  key={performer}
                  onClick={() => handlePerformerSelect(performer)}
                  className={`px-3 py-2 cursor-pointer hover:bg-accent transition-colors ${
                    index === highlightedIndex ? 'bg-accent' : ''
                  }`}
                >
                  {performer}
                </div>
              ))}
              {inputValue.trim() && !filteredPerformers.includes(inputValue.trim()) && (
                <div
                  onClick={() => handlePerformerSelect(inputValue.trim())}
                  className={`px-3 py-2 cursor-pointer hover:bg-accent transition-colors border-t border-border text-muted-foreground ${
                    highlightedIndex === filteredPerformers.length ? 'bg-accent' : ''
                  }`}
                >
                  <Search className="inline h-3 w-3 mr-2" />
                  Add "{inputValue.trim()}"
                </div>
              )}
            </>
          ) : inputValue.trim() ? (
            <div
              onClick={() => handlePerformerSelect(inputValue.trim())}
              className="px-3 py-2 cursor-pointer hover:bg-accent transition-colors text-muted-foreground"
            >
              <Search className="inline h-3 w-3 mr-2" />
              Add "{inputValue.trim()}"
            </div>
          ) : (
            <div className="px-3 py-2 text-muted-foreground text-sm">
              No performers found. Type to add a new one.
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default PerformerSelect;