import React, { useState, useEffect, useRef, useMemo } from 'react';
import { 
  Play, Save, Plus, Trash2, X, Move, Settings, 
  MessageSquare, GitBranch, Shuffle, Zap, Download, Upload,
  User, Volume2, FileText, FolderOpen, Layers, 
  CornerDownRight, AlertTriangle, MousePointer2, ChevronDown, ChevronRight,
  MonitorPlay, Terminal, Film, Code, FastForward, CheckCircle2
} from 'lucide-react';

// --- Constants & Defaults ---

const NODE_TYPES = {
  START: 'start',
  LINE: 'line',
  CHOICE: 'choice',
  RANDOM: 'random',
  COMMAND: 'command'
};

const DEFAULT_ACTOR = {
  id: 'narrator',
  name: 'Narrator',
  description: 'The standard storytelling voice.',
  color: '#94a3b8',
  portrait: null
};

const SNAP_THRESHOLD = 50; 

// Initial data
const DEFAULT_SCENE_ID = 'scene-1';
const INITIAL_SCENES = [
  {
    id: DEFAULT_SCENE_ID,
    parentId: null,
    name: 'Chapter 1: Intro',
    description: 'The beginning of the journey.',
    collapsed: false,
    nodes: [
      { id: 'start', type: NODE_TYPES.START, x: 100, y: 300, next: 'node-1' },
      { 
        id: 'node-1', 
        type: NODE_TYPES.LINE, 
        x: 400, 
        y: 300, 
        actorId: 'narrator', 
        text: "Welcome to the Dialogue Editor for Amorous 2.", 
        animation: "wave",
        condition: "",
        onStart: "Log introduction start",
        onFinish: "",
        next: 'node-2' 
      },
      {
        id: 'node-2',
        type: NODE_TYPES.CHOICE,
        x: 800,
        y: 300,
        actorId: 'player',
        text: "What would you like to do?",
        choices: [
          { id: 'c1', text: "Edit the graph", next: 'node-3' },
          { id: 'c2', text: "Test the player", next: null }
        ]
      },
      {
        id: 'node-3',
        type: NODE_TYPES.COMMAND,
        x: 1200,
        y: 200,
        command: 'camera_shake',
        commandArgs: 'intensity=5, duration=0.5',
        description: 'Shake camera when introduction finishes',
        next: 'node-4'
      },
      {
        id: 'node-4', 
        type: NODE_TYPES.LINE, 
        x: 1600, 
        y: 200, 
        actorId: 'narrator', 
        text: "I just executed a Camera Shake command!", 
        next: 'node-5' 
      },
      {
        id: 'node-5',
        type: NODE_TYPES.RANDOM,
        x: 2000,
        y: 200,
        choices: [
            { id: 'r1', text: 'Lucky Path', next: null },
            { id: 'r2', text: 'Normal Path', next: null }
        ],
        next: null
      }
    ]
  }
];

// --- Geometry Helpers ---

const HEADER_HEIGHT = 40; 
const BODY_HEIGHT = 80;   
const FOOTER_PADDING = 8; 
const CONNECTOR_ROW_HEIGHT = 28; // h-7
const CHOICE_ROW_HEIGHT = 36; // h-9

const getOutputPosition = (node, choiceId = null) => {
  // Node width is w-64 (256px).
  // Connector is absolute -right-5 (-20px) relative to the row container.
  // Center of connector is 276 - 12 = 264px from node left.
  const startX = node.x + 254; 
  
  const baseY = node.y + HEADER_HEIGHT + BODY_HEIGHT + FOOTER_PADDING; 
  let startY = baseY;

  if (choiceId && node.choices) {
     const index = node.choices.findIndex(c => c.id === choiceId);
     // Base + (Index * Height) + Half Height of Row
     startY = baseY + (index * CHOICE_ROW_HEIGHT) + (CHOICE_ROW_HEIGHT / 2); 
  } else {
     // Standard Next. Center of h-7 (28px) is 14px.
     startY = baseY + (CONNECTOR_ROW_HEIGHT / 2); 
  }
  return { x: startX, y: startY };
};

const getInputPosition = (node) => {
  // Input is centered on the border between header (40px) and body.
  // Visual alignment looks best slightly below header.
  return { x: node.x, y: node.y + 56 }; 
};

// --- Component Definitions ---

function Button({ onClick, children, variant = "primary", className = "", disabled = false, title="" }) {
  const variants = {
    primary: "bg-cyan-600 hover:bg-cyan-500 text-white shadow-lg shadow-cyan-900/20 active:translate-y-0.5",
    secondary: "bg-slate-700 hover:bg-slate-600 text-slate-200 border border-slate-600 shadow-sm active:translate-y-0.5",
    danger: "bg-red-600 hover:bg-red-500 text-white shadow-lg shadow-red-900/20 active:translate-y-0.5",
    ghost: "bg-transparent hover:bg-slate-700 text-slate-400 hover:text-white",
    icon: "p-1 hover:bg-slate-600 text-slate-400 hover:text-white rounded"
  };
  return (
    <button 
      onClick={onClick}
      disabled={disabled}
      title={title}
      className={`px-3 py-2 rounded font-medium transition-all flex items-center gap-2 ${variants[variant]} ${disabled ? 'opacity-50 cursor-not-allowed' : ''} ${className}`}
    >
      {children}
    </button>
  );
}

function ConnectorButton({ active, onDown, onDisconnect, color = "bg-cyan-500" }) {
  return (
    <div 
      className={`absolute -right-5 top-1/2 -translate-y-1/2 w-6 h-6 rounded-full border-2 flex items-center justify-center cursor-grab active:cursor-grabbing hover:scale-110 transition-transform z-30 bg-slate-800 ${active ? 'border-white' : 'border-slate-500'}`}
      onMouseDown={onDown}
      onClick={(e) => { if(active) { e.stopPropagation(); onDisconnect(); } }}
    >
      <div className={`w-2.5 h-2.5 rounded-full ${active ? color : 'bg-slate-500'}`} />
    </div>
  );
}

function Connection({ startNode, endNode, choiceId = null }) {
  const startPos = getOutputPosition(startNode, choiceId);
  const endPos = getInputPosition(endNode);

  const controlDist = Math.abs(endPos.x - startPos.x) * 0.5 + 50;
  const path = `M ${startPos.x} ${startPos.y} C ${startPos.x + controlDist} ${startPos.y}, ${endPos.x - controlDist} ${endPos.y}, ${endPos.x} ${endPos.y}`;

  return (
    <g>
      <path d={path} stroke="#0891b2" strokeWidth="3" fill="none" className="opacity-60" />
      <circle cx={startPos.x} cy={startPos.y} r="4" fill="#0891b2" />
      <circle cx={endPos.x} cy={endPos.y} r="4" fill="#0891b2" />
    </g>
  );
}

function NodeComponent({ node, overridePos, actors, isSelected, isCandidate, onMouseDown, onConnectorDown, onDisconnect }) {
  // overridePos is { x, y } when the node is being dragged (visual override)
  const renderX = overridePos ? overridePos.x : node.x;
  const renderY = overridePos ? overridePos.y : node.y;

  const actor = actors.find(a => a.id === node.actorId);
  
  const typeColors = {
    start: 'border-emerald-500',
    line: 'border-cyan-600',
    choice: 'border-orange-500',
    command: 'border-purple-500',
    random: 'border-pink-500'
  };

  const getTypeIcon = () => {
      switch(node.type) {
      case NODE_TYPES.START: return <Play size={14} className="text-emerald-400"/>;
      case NODE_TYPES.CHOICE: return <GitBranch size={14} className="text-orange-400"/>;
      case NODE_TYPES.COMMAND: return <Zap size={14} className="text-purple-400"/>;
      case NODE_TYPES.RANDOM: return <Shuffle size={14} className="text-pink-400"/>;
      default: return <MessageSquare size={14} className="text-cyan-400"/>;
    }
  };

  return (
    <div 
      className={`absolute w-64 rounded-lg border-2 shadow-xl flex flex-col pointer-events-auto bg-slate-800 select-none
        ${overridePos ? '' : 'transition-all duration-200'}
        ${typeColors[node.type] || 'border-slate-600'}
        ${isSelected ? 'ring-2 ring-white z-20' : 'z-10'}
        ${isCandidate ? 'ring-4 ring-green-400 shadow-[0_0_20px_rgba(74,222,128,0.5)] scale-105 z-30' : ''}
      `}
      style={{ left: renderX, top: renderY }}
      onMouseDown={onMouseDown}
    >
      {/* Input Socket (Visual Target) */}
      {node.type !== NODE_TYPES.START && (
        <div 
          className={`absolute -left-3 w-6 h-6 rounded-full border-2 bg-slate-900 flex items-center justify-center transition-colors z-30
           ${isCandidate ? 'border-green-400 bg-green-900' : 'border-slate-500'}
          `} 
          style={{ top: 44 }}
        >
           <div className={`w-2 h-2 rounded-full ${isCandidate ? 'bg-green-400' : 'bg-slate-500'}`} />
        </div>
      )}

      {/* Header */}
      <div className="h-10 px-3 flex items-center justify-between border-b border-white/10 bg-black/20 rounded-t-lg">
         <div className="flex items-center gap-2">
           {getTypeIcon()}
           <span className="text-xs font-bold text-slate-200 uppercase tracking-wider">{node.type}</span>
         </div>
         <span className="text-[10px] text-slate-500 font-mono">#{node.id.slice(-4)}</span>
      </div>

      {/* Body */}
      <div className="h-20 p-3 text-sm text-slate-300 relative overflow-hidden">
         {node.type === NODE_TYPES.COMMAND ? (
            <div className="flex flex-col gap-1">
               <span className="font-mono text-xs text-purple-300 bg-purple-900/30 px-2 py-1 rounded border border-purple-500/30 truncate">
                 {node.command || 'No Command'}
               </span>
               <span className="text-xs text-slate-400 italic leading-tight mt-1 line-clamp-2">
                 {node.description || 'No description provided.'}
               </span>
            </div>
         ) : node.type === NODE_TYPES.RANDOM ? (
            <div className="flex flex-col items-center justify-center h-full text-pink-300 gap-1 opacity-80">
                <Shuffle size={20}/>
                <span className="text-xs">Random Branch</span>
            </div>
         ) : (
           <>
             {actor && <div className="text-xs font-bold text-slate-400 mb-1">{actor.name}</div>}
             <div className="line-clamp-2 text-xs opacity-90">{node.text || '...'}</div>
             {/* Small indicators for extra properties */}
             <div className="absolute bottom-1 right-1 flex gap-1">
                {node.animation && <Film size={10} className="text-cyan-500" title={`Anim: ${node.animation}`}/>}
                {node.condition && <AlertTriangle size={10} className="text-yellow-500" title={`Cond: ${node.condition}`}/>}
                {(node.onStart || node.onFinish) && <Code size={10} className="text-emerald-500" title="Has instructions"/>}
             </div>
           </>
         )}
      </div>

      {/* Outputs */}
      <div className="bg-black/30 p-2 rounded-b-lg flex flex-col gap-2 border-t border-white/5 pt-2">
         {/* Standard Output (Line, Start, Command) */}
         {(node.type !== NODE_TYPES.CHOICE && node.type !== NODE_TYPES.RANDOM) && (
           <div className="flex justify-end items-center gap-2 relative h-7">
             <span className="text-[10px] uppercase text-slate-500 font-bold mr-2">Next</span>
             <ConnectorButton active={!!node.next} onDown={(e) => onConnectorDown(e, node.id)} onDisconnect={() => onDisconnect(node.id)} />
           </div>
         )}
         {/* Multiple Outputs (Choice, Random) */}
         {(node.type === NODE_TYPES.CHOICE || node.type === NODE_TYPES.RANDOM) && node.choices && node.choices.map((c, i) => (
           <div key={c.id} className="flex justify-between items-center gap-2 h-9 border-t border-white/5 first:border-0 relative">
             <span className={`text-[10px] truncate max-w-[120px] pl-1 ${node.type === NODE_TYPES.RANDOM ? 'text-pink-300 italic' : 'text-orange-200'}`}>
                {node.type === NODE_TYPES.RANDOM ? `Path ${i + 1}` : c.text}
             </span>
             <ConnectorButton 
                active={!!c.next} 
                color={node.type === NODE_TYPES.RANDOM ? "bg-pink-500" : "bg-orange-500"} 
                onDown={(e) => onConnectorDown(e, node.id, c.id)} 
                onDisconnect={() => onDisconnect(node.id, c.id)} 
             />
           </div>
         ))}
      </div>
    </div>
  );
}

// --- Main Application ---

export default function DialogueCreator() {
  // --- State ---
  const [scenes, setScenes] = useState(INITIAL_SCENES);
  const [activeSceneId, setActiveSceneId] = useState(DEFAULT_SCENE_ID);
  const [actors, setActors] = useState([DEFAULT_ACTOR, { id: 'player', name: 'Player', description: 'The main protagonist.', color: '#ec4899', portrait: null }]);
  
  const [selectedNodeId, setSelectedNodeId] = useState(null);
  const [selectedActorId, setSelectedActorId] = useState(null);
  const [renamingId, setRenamingId] = useState(null); 

  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [zoom, setZoom] = useState(1);
  const [mode, setMode] = useState('editor'); 
  
  // Interaction Refs (Latest Mutable State to avoid closure lag)
  const stateRef = useRef({
    pan: { x: 0, y: 0 },
    zoom: 1,
    nodes: [],
    activeSceneId: DEFAULT_SCENE_ID
  });

  const dragRef = useRef({
    active: false,
    type: null, // 'PAN', 'NODE', 'CONNECTION'
    startX: 0,
    startY: 0,
    initialPan: { x: 0, y: 0 },
    nodeId: null,
    initialNodePos: { x: 0, y: 0 },
    currentNodePos: null,
    connection: null // { sourceId, choiceId, startWorldX, startWorldY, currentWorldX, currentWorldY }
  });

  // State for rendering lines/candidates during drag (updates visuals only)
  // dragVisuals can be { type: 'CONNECTION', connection: {...}, candidateId }, or { type: 'NODE', nodeId, x, y }
  const [dragVisuals, setDragVisuals] = useState({ type: null, connection: null, candidateId: null });

  // Runtime State
  const [runtimeNode, setRuntimeNode] = useState(null);
  
  // Modal State
  const [confirmState, setConfirmState] = useState({ isOpen: false, title: '', message: '', onConfirm: null });

  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  // Derived State
  const activeScene = useMemo(() => scenes.find(s => s.id === activeSceneId) || scenes[0], [scenes, activeSceneId]);
  const nodes = activeScene ? activeScene.nodes : [];

  // --- Sync Refs ---
  useEffect(() => {
    stateRef.current.pan = pan;
    stateRef.current.zoom = zoom;
    stateRef.current.nodes = nodes;
    stateRef.current.activeSceneId = activeSceneId;
  }, [pan, zoom, nodes, activeSceneId]);

  // --- Handlers Defined BEFORE usage ---

  const handleLoadProject = (event) => {
    const file = event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = (e) => {
      try {
        const data = JSON.parse(e.target.result);
        if (data.scenes && data.actors) {
          const loadedScenes = data.scenes.map(s => ({
            parentId: null, 
            collapsed: false,
            description: '',
            ...s,
            nodes: s.nodes || []
          }));
          setScenes(loadedScenes);
          setActors(data.actors);
          setActiveSceneId(loadedScenes[0].id);
          setSelectedNodeId(null);
          setSelectedActorId(null);
        } else {
          alert("Invalid project file format.");
        }
      } catch (err) {
        console.error(err);
        alert("Failed to parse JSON file.");
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  };

  const exportData = () => {
    const data = JSON.stringify({ scenes, actors, meta: { version: "1.3", game: "Amorous 2" } }, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `amorous_project_${Date.now()}.json`;
    a.click();
  };

  const requestConfirm = (title, message, onConfirm) => {
    setConfirmState({ isOpen: true, title, message, onConfirm });
  };

  const handleConfirmAction = () => {
    if (confirmState.onConfirm) confirmState.onConfirm();
    setConfirmState({ ...confirmState, isOpen: false });
  };

  // --- Graph Manipulation ---

  // Helper to update nodes for the CURRENT scene without relying on closures
  const setNodesForActiveScene = (newNodesFn) => {
    setScenes(prev => {
      const targetId = stateRef.current.activeSceneId;
      return prev.map(s => s.id === targetId ? { ...s, nodes: typeof newNodesFn === 'function' ? newNodesFn(s.nodes) : newNodesFn } : s);
    });
  };

  const updateNode = (id, data) => {
    setNodesForActiveScene(curr => curr.map(n => n.id === id ? { ...n, ...data } : n));
  };

  const handleConnect = (sourceId, targetId, choiceId = null) => {
    if (sourceId === targetId) return;
    setNodesForActiveScene(curr => curr.map(n => {
      if (n.id !== sourceId) return n;
      if (choiceId) {
        return {
          ...n,
          choices: n.choices.map(c => c.id === choiceId ? { ...c, next: targetId } : c)
        };
      }
      return { ...n, next: targetId };
    }));
  };

  const disconnect = (nodeId, choiceId = null) => {
    setNodesForActiveScene(curr => curr.map(n => {
      if (n.id !== nodeId) return n;
      if (choiceId) {
        return {
           ...n,
           choices: n.choices.map(c => c.id === choiceId ? { ...c, next: null } : c)
        };
      }
      return { ...n, next: null };
    }));
  };

  // --- Interaction Event Handlers (Using Refs for Zero Lag) ---

  useEffect(() => {
    const handleGlobalMove = (e) => {
      if (!dragRef.current.active) return;

      const { type, startX, startY, initialPan, nodeId, initialNodePos, connection } = dragRef.current;
      const { zoom, pan, nodes } = stateRef.current;
      
      // Ensure canvas ref is available
      if (!canvasRef.current) return;
      const rect = canvasRef.current.getBoundingClientRect();

      if (type === 'PAN') {
        const dx = e.clientX - startX;
        const dy = e.clientY - startY;
        setPan({ x: initialPan.x + dx, y: initialPan.y + dy });
      } 
      else if (type === 'NODE') {
        // Instead of updating the whole nodes array every mousemove, keep an immediate 'currentNodePos'
        // in the dragRef and set a small render-only visual state to cause re-render.
        const dx = (e.clientX - startX) / zoom;
        const dy = (e.clientY - startY) / zoom;
        const newPos = { x: initialNodePos.x + dx, y: initialNodePos.y + dy };
        dragRef.current.currentNodePos = newPos;

        // update visual-only state for immediate rendering (both node and wires read from this)
        setDragVisuals({
          type: 'NODE',
          nodeId: nodeId,
          x: newPos.x,
          y: newPos.y,
          connection: null,
          candidateId: null
        });
      }
      else if (type === 'CONNECTION') {
        // Calculate Mouse Position in World Space
        // Use origin-top-left logic: (Screen - ContainerOffset - Pan) / Zoom
        const worldX = (e.clientX - rect.left - pan.x) / zoom;
        const worldY = (e.clientY - rect.top - pan.y) / zoom;

        // Snapping
        let closestDist = SNAP_THRESHOLD / zoom;
        let closestId = null;

        nodes.forEach(n => {
          if (n.id === connection.sourceId) return;
          const inputPos = getInputPosition(n);
          const dist = Math.hypot(inputPos.x - worldX, inputPos.y - worldY);
          if (dist < closestDist) {
            closestDist = dist;
            closestId = n.id;
          }
        });

        // Update visual drag state only (no heavy React tree updates)
        setDragVisuals({
          type: 'CONNECTION',
          connection: {
            ...connection,
            currentWorldX: closestId ? getInputPosition(nodes.find(n => n.id === closestId)).x : worldX,
            currentWorldY: closestId ? getInputPosition(nodes.find(n => n.id === closestId)).y : worldY
          },
          candidateId: closestId
        });
      }
    };

    const handleGlobalUp = (e) => {
      if (!dragRef.current.active) return;

      if (dragRef.current.type === 'CONNECTION') {
        // Commit connection if we have a candidate (recompute snap robustly)
        const { zoom, pan, nodes } = stateRef.current;
        const rect = canvasRef.current.getBoundingClientRect();
        
        const worldX = (e.clientX - rect.left - pan.x) / zoom;
        const worldY = (e.clientY - rect.top - pan.y) / zoom;
        
        let closestDist = SNAP_THRESHOLD / zoom;
        let closestId = null;
        nodes.forEach(n => {
          if (n.id === dragRef.current.connection.sourceId) return;
          const inputPos = getInputPosition(n);
          const dist = Math.hypot(inputPos.x - worldX, inputPos.y - worldY);
          if (dist < closestDist) {
            closestDist = dist;
            closestId = n.id;
          }
        });

        if (closestId) {
          handleConnect(dragRef.current.connection.sourceId, closestId, dragRef.current.connection.choiceId);
        }
      }
      else if (dragRef.current.type === 'NODE') {
        // Commit dragged node position to state once
        const nodeId = dragRef.current.nodeId;
        const finalPos = dragRef.current.currentNodePos || dragRef.current.initialNodePos;
        setNodesForActiveScene(curr => curr.map(n => n.id === nodeId ? { ...n, x: finalPos.x, y: finalPos.y } : n));
      }

      // Clean up drag state
      dragRef.current.active = false;
      dragRef.current.type = null;
      dragRef.current.nodeId = null;
      dragRef.current.connection = null;
      dragRef.current.currentNodePos = null;
      setDragVisuals({ type: null, connection: null, candidateId: null });
    };

    window.addEventListener('mousemove', handleGlobalMove);
    window.addEventListener('mouseup', handleGlobalUp);

    return () => {
      window.removeEventListener('mousemove', handleGlobalMove);
      window.removeEventListener('mouseup', handleGlobalUp);
    };
  }, []); 

  // --- Input Handlers ---

  const startPan = (e) => {
    // Start panning only when click directly on the main canvas (not on nodes)
    if (e.target === canvasRef.current) {
      setSelectedNodeId(null);
      setSelectedActorId(null);
      
      dragRef.current = {
        active: true,
        type: 'PAN',
        startX: e.clientX,
        startY: e.clientY,
        initialPan: { ...pan }
      };
    }
  };

  const startNodeDrag = (e, nodeId) => {
    e.stopPropagation();
    e.preventDefault();
    setSelectedNodeId(nodeId);
    setSelectedActorId(null);
    
    const node = nodes.find(n => n.id === nodeId);
    dragRef.current = {
      active: true,
      type: 'NODE',
      startX: e.clientX,
      startY: e.clientY,
      nodeId: nodeId,
      initialNodePos: { x: node.x, y: node.y },
      currentNodePos: { x: node.x, y: node.y }
    };

    // initial visual state for immediate feedback
    setDragVisuals({
      type: 'NODE',
      nodeId,
      x: node.x,
      y: node.y,
      connection: null,
      candidateId: null
    });
  };

  const startConnectionDrag = (e, nodeId, choiceId = null) => {
    e.stopPropagation();
    e.preventDefault(); 
    
    const node = nodes.find(n => n.id === nodeId);
    // use actual node position OR visual override if we are dragging it
    const startPos = getOutputPosition(node, choiceId);
    
    dragRef.current = {
      active: true,
      type: 'CONNECTION',
      connection: {
        sourceId: nodeId,
        choiceId,
        startWorldX: startPos.x,
        startWorldY: startPos.y,
        currentWorldX: startPos.x,
        currentWorldY: startPos.y
      }
    };
    
    // Initial visual state
    setDragVisuals({
      type: 'CONNECTION',
      connection: {
        sourceId: nodeId,
        choiceId,
        startWorldX: startPos.x,
        startWorldY: startPos.y,
        currentWorldX: startPos.x,
        currentWorldY: startPos.y
      },
      candidateId: null
    });
  };

  const handleWheel = (e) => {
    const zoomFactor = 1.1;
    const delta = e.deltaY > 0 ? 1 / zoomFactor : zoomFactor;
    const newZoom = Math.min(Math.max(0.1, zoom * delta), 4);
    
    const rect = canvasRef.current.getBoundingClientRect();
    const mouseX = e.clientX - rect.left;
    const mouseY = e.clientY - rect.top;
    
    const worldX = (mouseX - pan.x) / zoom;
    const worldY = (mouseY - pan.y) / zoom;
    
    const newPanX = mouseX - worldX * newZoom;
    const newPanY = mouseY - worldY * newZoom;

    setZoom(newZoom);
    setPan({ x: newPanX, y: newPanY });
  };

  // --- CRUD & Runtime ---

  const addScene = (parentId=null) => {
     const newId = `scene-${Date.now()}`;
     setScenes(prev => [...prev, { id: newId, parentId, name: 'New Story', collapsed: false, nodes: [{id:'start', type:'start', x:100, y:300, next:null}] }]);
     setActiveSceneId(newId);
  };

  const deleteScene = (id) => {
     if(scenes.length<=1) return;
     requestConfirm("Delete Story", "Are you sure?", () => {
        setScenes(prev => {
           const newScenes = prev.filter(s => s.id !== id);
           if(id === activeSceneId) setActiveSceneId(newScenes[0].id);
           return newScenes;
        });
     });
  };

  const updateScene = (id, fields) => {
    setScenes(scenes.map(s => s.id === id ? { ...s, ...fields } : s));
  };

  const toggleCollapse = (id) => {
    const scene = scenes.find(s => s.id === id);
    if (scene) updateScene(id, { collapsed: !scene.collapsed });
  };

  const addNode = (type) => {
     const id = `node-${Date.now()}`;
     
     // Calculate center based on the visible canvas area (excluding sidebars)
     let centerX = window.innerWidth / 2;
     let centerY = window.innerHeight / 2;
     
     if (canvasRef.current) {
        const rect = canvasRef.current.getBoundingClientRect();
        centerX = rect.width / 2;
        centerY = rect.height / 2;
     }

     // Convert screen center to world coordinates
     // x = (ScreenX - PanX) / Zoom - NodeHalfWidth
     const x = (-pan.x + centerX)/zoom - 128; // 128 is half of w-64 (256px)
     const y = (-pan.y + centerY)/zoom - 100; // Visual center offset

     const initialChoices = (type === NODE_TYPES.CHOICE || type === NODE_TYPES.RANDOM) 
        ? [{id:'c1', text: type === NODE_TYPES.CHOICE ? 'Option' : 'Path 1', next:null}] 
        : [];

     setNodesForActiveScene(curr => [...curr, { 
        id, 
        type, 
        x, 
        y, 
        actorId: actors[0].id, 
        text:"", 
        choices: initialChoices, 
        next:null,
        // Line specifics
        animation: "",
        condition: "",
        onStart: "",
        onFinish: ""
     }]);
  };

  const deleteNode = (id) => {
     requestConfirm("Delete Node", "Confirm deletion?", () => {
        setNodesForActiveScene(curr => curr.filter(n => n.id !== id).map(n => ({
           ...n, 
           next: n.next === id ? null : n.next,
           choices: n.choices ? n.choices.map(c => c.next === id ? {...c, next:null} : c) : []
        })));
        setSelectedNodeId(null);
     });
  };

  const deleteActor = (id) => {
     if(actors.length <= 1) return; 
     requestConfirm("Delete Actor", "Are you sure?", () => {
         setActors(actors.filter(a => a.id !== id));
         if(selectedActorId === id) setSelectedActorId(null);
     });
  };

  const startRuntime = () => { setMode('play'); setRuntimeNode(nodes.find(n=>n.id==='start')); };
  
  const playNext = (id) => { 
    if(!id) { setMode('editor'); return; } 
    
    const nextNode = nodes.find(n => n.id === id);
    if (!nextNode) { setMode('editor'); return; }

    // Logic for Random Node: immediately pick a child
    if (nextNode.type === NODE_TYPES.RANDOM) {
        if (nextNode.choices && nextNode.choices.length > 0) {
            const randomChoice = nextNode.choices[Math.floor(Math.random() * nextNode.choices.length)];
            playNext(randomChoice.next);
        } else {
            setMode('editor'); // Dead end
        }
        return;
    }

    setRuntimeNode(nextNode); 
  };

  // --- Rendering Helpers ---

  const renderTree = (parentId = null, level = 0) => {
    return scenes
      .filter(scene => scene.parentId === parentId)
      .map(scene => (
        <React.Fragment key={scene.id}>
          <div 
            className={`group flex items-center gap-1 p-1 pr-2 rounded cursor-pointer transition-colors text-sm ${
              activeSceneId === scene.id ? 'bg-cyan-900/30 border border-cyan-700/50' : 'hover:bg-slate-700 border border-transparent'
            }`}
            style={{ marginLeft: `${level * 12}px` }}
            onClick={() => {
              setActiveSceneId(scene.id);
              setSelectedNodeId(null);
              setSelectedActorId(null);
            }}
          >
             <button 
               onClick={(e) => { e.stopPropagation(); toggleCollapse(scene.id); }}
               className="p-1 text-slate-500 hover:text-white"
             >
               {scenes.some(s => s.parentId === scene.id) ? (
                 scene.collapsed ? <ChevronRight size={12}/> : <ChevronDown size={12}/>
               ) : <div className="w-3" />}
             </button>

             <FileText size={14} className={activeSceneId === scene.id ? 'text-cyan-400' : 'text-slate-500'}/>
             
             {renamingId === scene.id ? (
               <input 
                 autoFocus
                 className="bg-slate-900 text-white text-xs px-1 py-0.5 rounded outline-none w-full border border-cyan-500"
                 value={scene.name}
                 onChange={(e) => updateScene(scene.id, { name: e.target.value })}
                 onBlur={() => setRenamingId(null)}
                 onKeyDown={(e) => e.key === 'Enter' && setRenamingId(null)}
                 onClick={(e) => e.stopPropagation()}
               />
             ) : (
               <span 
                 className={`flex-1 truncate select-none ${activeSceneId === scene.id ? 'text-cyan-100 font-medium' : 'text-slate-400'}`}
                 onDoubleClick={(e) => { e.stopPropagation(); setRenamingId(scene.id); }}
               >
                 {scene.name}
               </span>
             )}

             <div className="opacity-0 group-hover:opacity-100 flex items-center">
                <button 
                  title="Add Child Story"
                  onClick={(e) => { e.stopPropagation(); addScene(scene.id); }}
                  className="text-slate-500 hover:text-green-400 p-1"
                >
                  <CornerDownRight size={12}/>
                </button>
                {scenes.length > 1 && (
                  <button 
                    title="Delete"
                    onClick={(e) => { e.stopPropagation(); deleteScene(scene.id); }}
                    className="text-slate-500 hover:text-red-400 p-1"
                  >
                    <X size={12}/>
                  </button>
                )}
             </div>
          </div>
          {!scene.collapsed && renderTree(scene.id, level + 1)}
        </React.Fragment>
      ));
  };

  // Helper to get a node position overridden by dragVisuals if currently dragging this node
  const getRenderNode = (node) => {
    if (dragVisuals.type === 'NODE' && dragVisuals.nodeId === node.id) {
      return { ...node, x: dragVisuals.x, y: dragVisuals.y };
    }
    return node;
  };

  return (
    <div className="flex flex-col h-screen w-full bg-slate-900 text-slate-100 font-sans overflow-hidden">
      
      {/* Header */}
      <header className="h-14 bg-slate-800 border-b border-slate-700 flex items-center justify-between px-4 z-20 shadow-md">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 bg-cyan-600 rounded flex items-center justify-center text-white font-bold shadow-lg shadow-cyan-900/20">D2</div>
          <h1 className="font-bold text-sm text-slate-200">Dialogue Creator</h1>
        </div>
        <div className="flex items-center gap-2">
          <input 
            type="file" 
            ref={fileInputRef} 
            className="hidden" 
            accept=".json"
            onChange={handleLoadProject} 
          />
          <Button variant="ghost" onClick={() => fileInputRef.current.click()} title="Load JSON">
             <Upload size={16}/> Load
          </Button>
          <Button variant="secondary" onClick={exportData} title="Save JSON">
             <Download size={16}/> Save
          </Button>
          <div className="h-6 w-px bg-slate-600 mx-2"></div>
          <div className="bg-slate-900 rounded px-3 py-1 text-xs text-slate-400 border border-slate-700 flex items-center gap-2 mr-2">
             <FolderOpen size={12}/>
             Scene: <span className="text-cyan-400 font-semibold">{activeScene ? activeScene.name : 'None'}</span>
          </div>
          <Button variant="primary" onClick={startRuntime}><Play size={16}/> Play</Button>
        </div>
      </header>

      <div className="flex-1 flex overflow-hidden relative">
        
        {/* Sidebar */}
        <aside className="w-72 bg-slate-800 border-r border-slate-700 flex flex-col z-10 shadow-xl select-none">
           <div className="flex-1 overflow-y-auto p-2">
              <div className="flex justify-between items-center mb-2 px-2">
                 <span className="text-xs font-bold text-slate-400 uppercase">Stories</span>
                 <button onClick={() => addScene(null)} className="text-cyan-400"><Plus size={16}/></button>
              </div>
              {renderTree(null)}
           </div>
           
           <div className="h-1/3 flex flex-col min-h-[150px] bg-slate-800/50">
             <div className="p-3 border-b border-slate-700 flex justify-between items-center">
                <h2 className="text-xs font-bold text-slate-400 uppercase tracking-wider flex items-center gap-2">
                  <User size={12}/> Actors
                </h2>
                <button onClick={() => setActors([...actors, { id: `actor-${Date.now()}`, name: 'New Actor', description: 'Description', color: '#64748b' }])} className="text-cyan-400 hover:text-cyan-300 p-1 hover:bg-slate-700 rounded"><Plus size={16}/></button>
             </div>
             <div className="flex-1 overflow-y-auto p-2 space-y-2">
               {actors.map(actor => (
                  <div 
                    key={actor.id} 
                    onClick={() => {
                        setSelectedActorId(actor.id);
                        setSelectedNodeId(null);
                    }}
                    className={`p-2 rounded border flex items-center gap-2 group cursor-pointer transition-all ${
                        selectedActorId === actor.id 
                        ? 'bg-purple-900/30 border-purple-500/50' 
                        : 'bg-slate-700 border-slate-600 hover:border-slate-500'
                    }`}
                  >
                    <div className="w-6 h-6 rounded-full flex-shrink-0 flex items-center justify-center text-[10px] font-bold text-white shadow-sm" style={{ backgroundColor: actor.color }}>
                      {actor.name.charAt(0)}
                    </div>
                    {renamingId === actor.id ? (
                        <input 
                            autoFocus
                            className="bg-slate-900 text-white text-xs px-1 rounded outline-none w-full border border-purple-500"
                            value={actor.name}
                            onChange={(e) => setActors(actors.map(a => a.id === actor.id ? { ...a, name: e.target.value } : a))}
                            onBlur={() => setRenamingId(null)}
                            onKeyDown={(e) => e.key === 'Enter' && setRenamingId(null)}
                            onClick={(e) => e.stopPropagation()}
                        />
                    ) : (
                        <div 
                            className="flex-1 min-w-0 text-xs text-slate-200 truncate"
                            onDoubleClick={(e) => { e.stopPropagation(); setRenamingId(actor.id); }}
                        >
                            {actor.name}
                        </div>
                    )}
                  </div>
                ))}
             </div>
           </div>

           <div className="p-4 border-t border-slate-700 bg-slate-800">
             <div className="grid grid-cols-2 gap-2">
                <Button variant="secondary" className="justify-center text-xs h-8" onClick={() => addNode(NODE_TYPES.LINE)}>
                  <MessageSquare size={14} className="text-cyan-400"/> Line
                </Button>
                <Button variant="secondary" className="justify-center text-xs h-8" onClick={() => addNode(NODE_TYPES.CHOICE)}>
                   <GitBranch size={14} className="text-orange-400"/> Choice
                </Button>
                <Button variant="secondary" className="justify-center text-xs h-8" onClick={() => addNode(NODE_TYPES.COMMAND)}>
                   <Zap size={14} className="text-purple-400"/> Instruct
                </Button>
                <Button variant="secondary" className="justify-center text-xs h-8" onClick={() => addNode(NODE_TYPES.RANDOM)}>
                   <Shuffle size={14} className="text-emerald-400"/> Random
                </Button>
             </div>
           </div>
        </aside>

        {/* Canvas */}
        <main 
          className="flex-1 bg-slate-900 relative overflow-hidden cursor-grab active:cursor-grabbing"
          onMouseDown={startPan}
          onWheel={handleWheel}
          ref={canvasRef}
        >
          {/* Grid */}
          <div 
            className="absolute inset-0 opacity-20 pointer-events-none"
            style={{ 
              backgroundImage: 'radial-gradient(#64748b 1px, transparent 1px)', 
              backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
              backgroundPosition: `${pan.x}px ${pan.y}px` 
            }} 
          />
          
          <div 
            className="absolute top-0 left-0 w-full h-full origin-top-left pointer-events-none"
            style={{ 
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
              transformOrigin: '0 0'
            }}
          >
             <svg className="absolute top-0 left-0 w-[50000px] h-[50000px] pointer-events-none overflow-visible">
                {/* Existing Connections */}
                {nodes.map(node => {
                  const outputLinks = [];
                  if (node.next) outputLinks.push({ target: node.next, choice: null });
                  if (node.choices) node.choices.forEach(c => { if(c.next) outputLinks.push({ target: c.next, choice: c.id }); });

                  return outputLinks.map((link, i) => {
                      const target = nodes.find(n => n.id === link.target);
                      if (!target) return null;

                      // Use render-time node positions (apply drag override if needed)
                      const startNodeForRender = getRenderNode(node);
                      const endNodeForRender = getRenderNode(target);

                      return <Connection key={`${node.id}-${i}`} startNode={startNodeForRender} endNode={endNodeForRender} choiceId={link.choice} />;
                  });
                })}
                
                {/* Active Drag Line */}
                {dragVisuals.type === 'CONNECTION' && dragVisuals.connection && (
                    (() => {
                        const startX = dragVisuals.connection.startWorldX;
                        const startY = dragVisuals.connection.startWorldY;
                        const endX = dragVisuals.connection.currentWorldX;
                        const endY = dragVisuals.connection.currentWorldY;
                        
                        const controlDist = Math.abs(endX - startX) * 0.5 + 50;
                        const dPath = `M ${startX} ${startY} C ${startX + controlDist} ${startY}, ${endX - controlDist} ${endY}, ${endX} ${endY}`;

                        return (
                            <g>
                                <path 
                                    d={dPath} 
                                    stroke={dragVisuals.candidateId ? "#4ade80" : "#06b6d4"} 
                                    strokeWidth="3" 
                                    fill="none" 
                                    strokeDasharray="5,5"
                                    className="animate-dash opacity-80"
                                />
                                <circle cx={endX} cy={endY} r="3" fill={dragVisuals.candidateId ? "#4ade80" : "#06b6d4"} />
                            </g>
                        );
                    })()
                )}
             </svg>

             {nodes.map(node => (
               <NodeComponent 
                 key={node.id} 
                 node={node} 
                 actors={actors}
                 isSelected={selectedNodeId === node.id}
                 isCandidate={dragVisuals.candidateId === node.id}
                 overridePos={dragVisuals.type === 'NODE' && dragVisuals.nodeId === node.id ? { x: dragVisuals.x, y: dragVisuals.y } : null}
                 onMouseDown={(e) => startNodeDrag(e, node.id)}
                 onConnectorDown={startConnectionDrag}
                 onDisconnect={disconnect}
               />
             ))}
          </div>
        </main>

        {/* Inspector (Right) */}
        <aside className="w-80 bg-slate-800 border-l border-slate-700 flex flex-col z-20 shadow-xl">
            {/* Inspector Content */}
            {selectedActorId && (() => {
                const actor = actors.find(a => a.id === selectedActorId);
                if (!actor) return null;
                return (
                    <div className="flex flex-col h-full animate-slide-in-right">
                        <div className="p-4 border-b border-slate-700 bg-slate-800 flex items-center justify-between">
                            <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-purple-900 text-purple-200">Actor</span>
                            <button onClick={() => deleteActor(actor.id)} className="text-slate-500 hover:text-red-400 p-1"><Trash2 size={16}/></button>
                        </div>
                        <div className="flex-1 overflow-y-auto p-4 space-y-6">
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Name</label>
                                <input 
                                    className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-purple-500 outline-none"
                                    value={actor.name}
                                    onChange={(e) => setActors(actors.map(a => a.id === actor.id ? { ...a, name: e.target.value } : a))}
                                />
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Color</label>
                                <div className="flex gap-2">
                                    <input type="color" className="h-9 w-12 bg-transparent cursor-pointer rounded" value={actor.color} onChange={(e) => setActors(actors.map(a => a.id === actor.id ? { ...a, color: e.target.value } : a))} />
                                    <input className="flex-1 bg-slate-900 border border-slate-700 rounded p-2 text-sm font-mono" value={actor.color} onChange={(e) => setActors(actors.map(a => a.id === actor.id ? { ...a, color: e.target.value } : a))} />
                                </div>
                            </div>
                            <div className="space-y-2">
                                <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Description</label>
                                <textarea 
                                    className="w-full h-32 bg-slate-900 border border-slate-700 rounded p-3 text-sm focus:border-purple-500 outline-none resize-none"
                                    value={actor.description || ''}
                                    onChange={(e) => setActors(actors.map(a => a.id === actor.id ? { ...a, description: e.target.value } : a))}
                                />
                            </div>
                        </div>
                    </div>
                );
            })()}

            {selectedNodeId && !selectedActorId && (() => {
                const node = nodes.find(n => n.id === selectedNodeId);
                if (!node) return null;
                return (
                    <div className="flex flex-col h-full animate-slide-in-right">
                        <div className="p-4 border-b border-slate-700 bg-slate-800 flex items-center justify-between">
                            <span className={`text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded ${node.type === NODE_TYPES.COMMAND ? 'bg-purple-900 text-purple-200' : node.type === NODE_TYPES.RANDOM ? 'bg-pink-900 text-pink-200' : 'bg-cyan-900 text-cyan-200'}`}>
                                {node.type === NODE_TYPES.COMMAND ? 'Instruction' : node.type}
                            </span>
                            {node.type !== 'start' && <button onClick={() => deleteNode(node.id)} className="text-slate-500 hover:text-red-400 p-1"><Trash2 size={16}/></button>}
                        </div>

                        <div className="flex-1 overflow-y-auto p-4 space-y-6">
                            {(node.type === NODE_TYPES.LINE || node.type === NODE_TYPES.CHOICE) && (
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-400 flex items-center gap-2 uppercase tracking-wide"><User size={12}/> Speaker</label>
                                    <select 
                                        className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-cyan-500 outline-none text-slate-200"
                                        value={node.actorId || ''}
                                        onChange={(e) => updateNode(node.id, { actorId: e.target.value })}
                                    >
                                        {actors.map(a => <option key={a.id} value={a.id}>{a.name}</option>)}
                                    </select>
                                </div>
                            )}

                            {(node.type === NODE_TYPES.LINE || node.type === NODE_TYPES.CHOICE) && (
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Dialogue</label>
                                    <textarea 
                                        className="w-full h-32 bg-slate-900 border border-slate-700 rounded p-3 text-sm focus:border-cyan-500 outline-none resize-none text-slate-200 leading-relaxed"
                                        value={node.text}
                                        onChange={(e) => updateNode(node.id, { text: e.target.value })}
                                        placeholder="What does the character say?"
                                    />
                                </div>
                            )}

                            {node.type === NODE_TYPES.LINE && (
                                <>
                                <div className="grid grid-cols-2 gap-2">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><Film size={12}/> Animation</label>
                                        <input 
                                            className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-cyan-500 outline-none"
                                            value={node.animation || ''}
                                            onChange={(e) => updateNode(node.id, { animation: e.target.value })}
                                            placeholder="idle"
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><AlertTriangle size={12}/> Condition</label>
                                        <input 
                                            className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-cyan-500 outline-none"
                                            value={node.condition || ''}
                                            onChange={(e) => updateNode(node.id, { condition: e.target.value })}
                                            placeholder="hp > 0"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><FastForward size={12}/> On Start</label>
                                    <input 
                                        className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-cyan-500 outline-none"
                                        value={node.onStart || ''}
                                        onChange={(e) => updateNode(node.id, { onStart: e.target.value })}
                                        placeholder="e.g. Play dramatic music"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wide flex items-center gap-1"><CheckCircle2 size={12}/> On Finish</label>
                                    <input 
                                        className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-cyan-500 outline-none"
                                        value={node.onFinish || ''}
                                        onChange={(e) => updateNode(node.id, { onFinish: e.target.value })}
                                        placeholder="e.g. Add item to inventory"
                                    />
                                </div>
                                </>
                            )}

                            {node.type === NODE_TYPES.COMMAND && (
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-purple-400 uppercase tracking-wide flex items-center gap-2"><Zap size={12}/> Command</label>
                                        <input 
                                            className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm font-mono text-purple-300 focus:border-purple-500 outline-none"
                                            value={node.command || ''}
                                            onChange={(e) => updateNode(node.id, { command: e.target.value })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Arguments</label>
                                        <textarea 
                                            className="w-full h-20 bg-slate-900 border border-slate-700 rounded p-2 text-sm font-mono text-slate-300 focus:border-purple-500 outline-none resize-none"
                                            value={node.commandArgs || ''}
                                            onChange={(e) => updateNode(node.id, { commandArgs: e.target.value })}
                                        />
                                    </div>
                                    <div className="space-y-2">
                                        <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Description</label>
                                        <input 
                                            className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-300 focus:border-purple-500 outline-none"
                                            value={node.description || ''}
                                            onChange={(e) => updateNode(node.id, { description: e.target.value })}
                                        />
                                    </div>
                                </div>
                            )}

                            {(node.type === NODE_TYPES.CHOICE || node.type === NODE_TYPES.RANDOM) && (
                                <div className="space-y-3">
                                    <label className="text-xs font-bold text-slate-400 uppercase tracking-wide flex items-center gap-2">
                                        {node.type === NODE_TYPES.RANDOM ? <Shuffle size={12}/> : <GitBranch size={12}/>} 
                                        {node.type === NODE_TYPES.RANDOM ? 'Random Outcomes' : 'Branching Options'}
                                    </label>
                                    <div className="space-y-2">
                                        {node.choices.map((choice, idx) => (
                                            <div key={choice.id} className="flex gap-2 items-start">
                                                {node.type === NODE_TYPES.CHOICE ? (
                                                    <input 
                                                        className="flex-1 bg-slate-900 border border-slate-700 rounded p-2 text-sm text-slate-200 focus:border-orange-500 outline-none"
                                                        value={choice.text}
                                                        onChange={(e) => {
                                                            const newChoices = [...node.choices];
                                                            newChoices[idx].text = e.target.value;
                                                            updateNode(node.id, { choices: newChoices });
                                                        }}
                                                    />
                                                ) : (
                                                    <div className="flex-1 bg-slate-900/50 border border-slate-700/50 rounded p-2 text-sm text-pink-300 italic select-none cursor-not-allowed">
                                                        Path {idx + 1}
                                                    </div>
                                                )}
                                                <button 
                                                    className="text-slate-500 hover:text-red-400 p-2 rounded hover:bg-slate-700"
                                                    onClick={() => {
                                                        const newChoices = node.choices.filter(c => c.id !== choice.id);
                                                        updateNode(node.id, { choices: newChoices });
                                                    }}
                                                >
                                                    <X size={14}/>
                                                </button>
                                            </div>
                                        ))}
                                        <Button variant="secondary" className="w-full text-xs justify-center" onClick={() => {
                                            const newId = `c-${Date.now()}`;
                                            updateNode(node.id, { choices: [...node.choices, { id: newId, text: node.type === NODE_TYPES.CHOICE ? "New Option" : `Path ${node.choices.length + 1}`, next: null }]});
                                        }}>
                                            <Plus size={12}/> Add {node.type === NODE_TYPES.RANDOM ? 'Path' : 'Option'}
                                        </Button>
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                );
            })()}

            {!selectedNodeId && !selectedActorId && activeScene && (
                <div className="flex flex-col h-full animate-fade-in">
                    <div className="p-4 border-b border-slate-700 bg-slate-800 flex items-center justify-between">
                         <span className="text-xs font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-emerald-900 text-emerald-200">Story Settings</span>
                    </div>
                    <div className="flex-1 overflow-y-auto p-4 space-y-6">
                        <div className="p-4 bg-slate-700/30 rounded border border-slate-700 text-center">
                            <Layers size={32} className="mx-auto text-emerald-500 mb-2"/>
                            <h3 className="text-sm font-semibold text-slate-200">Current Story</h3>
                        </div>
                        
                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Name</label>
                            <input 
                                className="w-full bg-slate-900 border border-slate-700 rounded p-2 text-sm focus:border-emerald-500 outline-none"
                                value={activeScene.name}
                                onChange={(e) => updateScene(activeScene.id, { name: e.target.value })}
                            />
                        </div>

                        <div className="space-y-2">
                            <label className="text-xs font-bold text-slate-400 uppercase tracking-wide">Description</label>
                            <textarea 
                                className="w-full h-32 bg-slate-900 border border-slate-700 rounded p-3 text-sm focus:border-emerald-500 outline-none resize-none"
                                placeholder="What happens in this story?"
                                value={activeScene.description || ''}
                                onChange={(e) => updateScene(activeScene.id, { description: e.target.value })}
                            />
                        </div>

                        <div className="pt-4 border-t border-slate-700">
                             <div className="text-xs text-slate-500 mb-2">Stats</div>
                             <div className="flex justify-between text-sm text-slate-300">
                                <span>Node Count:</span>
                                <span>{activeScene.nodes.length}</span>
                             </div>
                             <div className="flex justify-between text-sm text-slate-300">
                                <span>Word Count (Approx):</span>
                                <span>{activeScene.nodes.reduce((acc, n) => acc + (n.text ? n.text.split(' ').length : 0), 0)}</span>
                             </div>
                        </div>
                    </div>
                </div>
            )}
        </aside>
      </div>

      {/* Confirmation Modal */}
      {confirmState.isOpen && (
        <div className="absolute inset-0 z-[60] bg-black/80 flex items-center justify-center p-4 animate-fade-in">
           <div className="bg-slate-800 border border-slate-600 rounded-lg shadow-2xl max-w-md w-full animate-slide-up p-6">
              <h3 className="font-bold text-slate-200 mb-2">{confirmState.title}</h3>
              <p className="text-slate-300 text-sm mb-6">{confirmState.message}</p>
              <div className="flex justify-end gap-2">
                 <Button variant="secondary" onClick={() => setConfirmState({ ...confirmState, isOpen: false })}>Cancel</Button>
                 <Button variant="danger" onClick={handleConfirmAction}>Confirm</Button>
              </div>
           </div>
        </div>
      )}

      {/* Play Mode Overlay */}
      {mode === 'play' && runtimeNode && (
        <div className="absolute inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 animate-fade-in">
            {/* Exit Button */}
            <button className="absolute top-6 right-6 text-slate-400 hover:text-white transition-colors" onClick={()=>setMode('editor')}>
                <X size={32} />
            </button>

            <div className="w-full max-w-2xl bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden flex flex-col relative animate-scale-up">
                
                {(() => {
                    const currentActor = actors.find(a => a.id === runtimeNode.actorId) || DEFAULT_ACTOR;
                    const isCommand = runtimeNode.type === NODE_TYPES.COMMAND;
                    
                    return (
                        <>
                        {/* Command Visualization */}
                        {isCommand ? (
                            <div className="p-12 flex flex-col items-center text-center gap-4">
                                <div className="w-16 h-16 rounded-full bg-purple-900/50 flex items-center justify-center text-purple-400 ring-2 ring-purple-500/50">
                                    <Zap size={32} />
                                </div>
                                <h3 className="text-xl font-bold text-purple-200 uppercase tracking-widest">Command</h3>
                                <div className="bg-slate-950 rounded p-4 border border-purple-500/30 w-full font-mono text-sm text-purple-300 shadow-inner">
                                    <div className="font-bold mb-1">{runtimeNode.command}</div>
                                    <div className="opacity-70 text-xs">{runtimeNode.commandArgs}</div>
                                </div>
                                <Button onClick={() => playNext(runtimeNode.next)} className="mt-4 w-full justify-center py-3">
                                    Continue
                                </Button>
                            </div>
                        ) : (
                            /* Dialogue Visualization */
                            <div className="flex flex-col">
                                {/* Character Header */}
                                {runtimeNode.actorId && (
                                    <div className="px-8 py-6 border-b border-slate-800 flex items-center gap-4 bg-slate-900/50">
                                        <div 
                                        className="w-12 h-12 rounded-full flex items-center justify-center text-lg font-bold text-white shadow-lg ring-2 ring-white/10"
                                        style={{ backgroundColor: currentActor.color }}
                                        >
                                        {currentActor.name.charAt(0)}
                                        </div>
                                        <div>
                                        <div className="text-lg font-bold text-slate-100">{currentActor.name}</div>
                                        <div className="text-xs text-slate-500 font-medium uppercase tracking-wider flex items-center gap-1">
                                            <MonitorPlay size={10} /> Speaking
                                        </div>
                                        </div>
                                    </div>
                                )}
                                
                                {/* Text Body */}
                                <div className="p-8 min-h-[160px] flex items-center justify-center text-center bg-gradient-to-b from-slate-900 to-slate-900/50 flex-col">
                                    <p className="text-xl text-slate-200 leading-relaxed font-medium">
                                    "{runtimeNode.text}"
                                    </p>
                                    {(runtimeNode.animation || runtimeNode.onStart || runtimeNode.onFinish) && (
                                        <div className="mt-4 flex gap-2 text-xs text-slate-500 bg-slate-950/50 px-2 py-1 rounded border border-slate-800">
                                            {runtimeNode.animation && <span className="flex items-center gap-1"><Film size={10}/> {runtimeNode.animation}</span>}
                                            {runtimeNode.onStart && <span className="flex items-center gap-1"><FastForward size={10}/> Start: {runtimeNode.onStart}</span>}
                                            {runtimeNode.onFinish && <span className="flex items-center gap-1"><CheckCircle2 size={10}/> End: {runtimeNode.onFinish}</span>}
                                        </div>
                                    )}
                                </div>

                                {/* Footer / Choices */}
                                <div className="p-4 bg-slate-950/50 border-t border-slate-800">
                                {runtimeNode.choices && runtimeNode.choices.length > 0 ? (
                                    <div className="grid gap-3">
                                        {runtimeNode.choices.map(c => (
                                            <button 
                                                key={c.id}
                                                onClick={(e) => { e.stopPropagation(); playNext(c.next); }}
                                                className="w-full text-left p-4 rounded-xl bg-slate-800 hover:bg-slate-700 border border-slate-700 hover:border-cyan-500 transition-all group flex items-center justify-between shadow-sm"
                                            >
                                                <span className="text-slate-200 font-medium group-hover:text-white pl-2 border-l-2 border-transparent group-hover:border-cyan-400 transition-all">{c.text}</span>
                                                <ChevronRight size={16} className="text-slate-500 group-hover:text-cyan-400" />
                                            </button>
                                        ))}
                                    </div>
                                ) : (
                                    /* Next Button for simple lines */
                                    <button 
                                        onClick={() => playNext(runtimeNode.next)}
                                        className="w-full p-4 rounded-xl bg-cyan-600 hover:bg-cyan-500 text-white font-bold tracking-wide transition-all shadow-lg shadow-cyan-900/20 flex items-center justify-center gap-2 group"
                                    >
                                        Next <ChevronRight size={16} className="group-hover:translate-x-1 transition-transform"/>
                                    </button>
                                )}
                                </div>
                            </div>
                        )}
                        </>
                    );
                })()}
            </div>
        </div>
      )}
    </div>
  );
}