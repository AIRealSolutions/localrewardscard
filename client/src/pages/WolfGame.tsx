import React, { useState } from 'react';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Badge } from '@/components/ui/badge';

interface Player {
  id: string;
  name: string;
}

interface HoleScore {
  holeNumber: number;
  scores: Record<string, number>; // player id -> score
  wolfPlayerId: string; // who is the wolf this hole
}

type GamePhase = 'setup' | 'playing' | 'complete';

export default function WolfGame() {
  const [phase, setPhase] = useState<GamePhase>('setup');
  const [players, setPlayers] = useState<Player[]>([
    { id: '1', name: '' },
    { id: '2', name: '' },
    { id: '3', name: '' },
  ]);
  const [holes, setHoles] = useState<HoleScore[]>([]);
  const [currentHole, setCurrentHole] = useState(0);
  const [totalHoles, setTotalHoles] = useState(18);
  const [holesSetup, setHolesSetup] = useState(false);

  // Start game
  const handleStartGame = () => {
    if (!players.every((p) => p.name.trim())) {
      alert('Please enter all player names');
      return;
    }
    setHolesSetup(true);
  };

  // Initialize holes
  const handleInitializeHoles = () => {
    const newHoles = Array.from({ length: totalHoles }, (_, i) => ({
      holeNumber: i + 1,
      scores: {} as Record<string, number>,
      wolfPlayerId: players[i % 3].id, // Rotate wolf among players
    }));
    setHoles(newHoles);
    setCurrentHole(0);
    setPhase('playing');
  };

  // Update player name
  const handlePlayerNameChange = (id: string, name: string) => {
    setPlayers(players.map((p) => (p.id === id ? { ...p, name } : p)));
  };

  // Record scores for current hole
  const handleScoreChange = (playerId: string, score: number) => {
    const hole = holes[currentHole];
    const newScores = { ...hole.scores, [playerId]: score };
    const newHoles = [...holes];
    newHoles[currentHole] = { ...hole, scores: newScores };
    setHoles(newHoles);
  };

  // Move to next hole
  const handleNextHole = () => {
    const hole = holes[currentHole];
    if (!players.every((p) => hole.scores[p.id] !== undefined)) {
      alert('Please enter scores for all players');
      return;
    }
    if (currentHole < totalHoles - 1) {
      setCurrentHole(currentHole + 1);
    } else {
      setPhase('complete');
    }
  };

  // Calculate points for a hole
  const calculateHolePoints = (holeIndex: number) => {
    const hole = holes[holeIndex];
    const scores = hole.scores;
    const wolfId = hole.wolfPlayerId;
    const otherPlayers = players.filter((p) => p.id !== wolfId);

    const points: Record<string, number> = {};
    players.forEach((p) => (points[p.id] = 0));

    const wolfScore = scores[wolfId];
    otherPlayers.forEach((player) => {
      const playerScore = scores[player.id];
      if (playerScore < wolfScore) {
        // Player beat wolf
        points[player.id] += 1;
        points[wolfId] -= 1;
      } else if (playerScore > wolfScore) {
        // Wolf beat player
        points[wolfId] += 1;
        points[player.id] -= 1;
      }
    });

    return points;
  };

  // Calculate cumulative scores
  const calculateTotalScores = () => {
    const totals: Record<string, number> = {};
    players.forEach((p) => (totals[p.id] = 0));

    holes.forEach((_, index) => {
      const points = calculateHolePoints(index);
      players.forEach((p) => {
        totals[p.id] += points[p.id];
      });
    });

    return totals;
  };

  // SETUP PHASE
  if (phase === 'setup') {
    return (
      <div className="min-h-screen bg-gradient-to-b from-green-50 to-green-100 p-4">
        <div className="max-w-md mx-auto">
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="text-3xl">🏌️ 3-Man Wolf</CardTitle>
              <CardDescription>Enter player names to begin</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {players.map((player) => (
                <Input
                  key={player.id}
                  placeholder={`Player ${player.id}`}
                  value={player.name}
                  onChange={(e) => handlePlayerNameChange(player.id, e.target.value)}
                  className="text-lg"
                />
              ))}
              <Button onClick={handleStartGame} className="w-full bg-green-600 hover:bg-green-700" size="lg">
                Next
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // HOLES SETUP
  if (!holesSetup) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-green-50 to-green-100 p-4">
        <div className="max-w-md mx-auto">
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle>Select Holes</CardTitle>
              <CardDescription>How many holes will you play?</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="grid grid-cols-2 gap-2">
                {[9, 18].map((n) => (
                  <Button
                    key={n}
                    variant={totalHoles === n ? 'default' : 'outline'}
                    onClick={() => setTotalHoles(n)}
                    size="lg"
                  >
                    {n} Holes
                  </Button>
                ))}
              </div>
              <Button onClick={handleInitializeHoles} className="w-full bg-green-600 hover:bg-green-700" size="lg">
                Start Playing
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    );
  }

  // PLAYING PHASE
  if (phase === 'playing') {
    const hole = holes[currentHole];
    const wolfName = players.find((p) => p.id === hole.wolfPlayerId)?.name;

    return (
      <div className="min-h-screen bg-gradient-to-b from-green-50 to-green-100 p-4">
        <div className="max-w-2xl mx-auto space-y-4">
          {/* Header */}
          <Card className="shadow-lg">
            <CardHeader className="pb-3">
              <div className="flex items-center justify-between">
                <div>
                  <CardTitle className="text-2xl">Hole {hole.holeNumber} of {totalHoles}</CardTitle>
                  <CardDescription>🐺 {wolfName} is the WOLF</CardDescription>
                </div>
                <Badge variant="outline" className="text-lg px-3 py-1">
                  {currentHole + 1} / {totalHoles}
                </Badge>
              </div>
            </CardHeader>
          </Card>

          {/* Score Input */}
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle>Enter Scores</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {players.map((player) => (
                <div key={player.id} className="flex items-center justify-between gap-2">
                  <label className="font-medium w-32">{player.name}</label>
                  <input
                    type="number"
                    min="1"
                    max="15"
                    placeholder="Score"
                    value={hole.scores[player.id] ?? ''}
                    onChange={(e) => handleScoreChange(player.id, parseInt(e.target.value) || 0)}
                    className="border rounded px-3 py-2 w-20 text-lg text-center"
                  />
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Leaderboard */}
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle className="text-sm">Running Scores</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-2">
                {players.map((player) => {
                  const total = Object.keys(holes)
                    .slice(0, currentHole + 1)
                    .reduce((sum, i) => {
                      const holeIdx = parseInt(i);
                      const holePoints = calculateHolePoints(holeIdx);
                      return sum + (holePoints[player.id] || 0);
                    }, 0);

                  return (
                    <div key={player.id} className="flex justify-between items-center">
                      <span>{player.name}</span>
                      <span className={`text-lg font-bold ${total > 0 ? 'text-green-600' : total < 0 ? 'text-red-600' : ''}`}>
                        {total > 0 ? '+' : ''}{total}
                      </span>
                    </div>
                  );
                })}
              </div>
            </CardContent>
          </Card>

          {/* Navigation */}
          <Button onClick={handleNextHole} className="w-full bg-green-600 hover:bg-green-700" size="lg">
            {currentHole === totalHoles - 1 ? 'Finish Game' : 'Next Hole'}
          </Button>
        </div>
      </div>
    );
  }

  // COMPLETE PHASE
  if (phase === 'complete') {
    const totals = calculateTotalScores();
    const sorted = players.sort((a, b) => (totals[b.id] || 0) - (totals[a.id] || 0));

    return (
      <div className="min-h-screen bg-gradient-to-b from-green-50 to-green-100 p-4">
        <div className="max-w-2xl mx-auto space-y-4">
          <Card className="shadow-lg bg-gradient-to-r from-yellow-100 to-yellow-50">
            <CardHeader>
              <CardTitle className="text-3xl text-center">🏆 Game Complete!</CardTitle>
            </CardHeader>
          </Card>

          {/* Final Scores */}
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle>Final Leaderboard</CardTitle>
            </CardHeader>
            <CardContent>
              <div className="space-y-3">
                {sorted.map((player, idx) => (
                  <div
                    key={player.id}
                    className={`flex items-center justify-between p-3 rounded-lg ${
                      idx === 0 ? 'bg-yellow-100' : idx === 1 ? 'bg-gray-100' : 'bg-orange-100'
                    }`}
                  >
                    <div className="flex items-center gap-3">
                      <span className="text-2xl font-bold">#{idx + 1}</span>
                      <span className="text-lg font-medium">{player.name}</span>
                    </div>
                    <span className="text-2xl font-bold">{totals[player.id] > 0 ? '+' : ''}{totals[player.id]}</span>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>

          {/* Hole Summary */}
          <Card className="shadow-lg">
            <CardHeader>
              <CardTitle>Hole-by-Hole Summary</CardTitle>
            </CardHeader>
            <CardContent>
              <Tabs defaultValue="0" className="w-full">
                <TabsList className="grid grid-cols-6 w-full mb-4 flex-wrap h-auto gap-1">
                  {holes.map((hole, idx) => (
                    <TabsTrigger key={idx} value={idx.toString()} className="text-xs">
                      {hole.holeNumber}
                    </TabsTrigger>
                  ))}
                </TabsList>
                {holes.map((hole, idx) => (
                  <TabsContent key={idx} value={idx.toString()} className="space-y-2">
                    <div className="text-sm text-gray-600 mb-3">
                      🐺 {players.find((p) => p.id === hole.wolfPlayerId)?.name} was the wolf
                    </div>
                    {players.map((player) => {
                      const points = calculateHolePoints(idx);
                      return (
                        <div key={player.id} className="flex justify-between">
                          <span>{player.name}:</span>
                          <div className="text-right">
                            <span className="mr-3 text-gray-600">{hole.scores[player.id]}</span>
                            <span className={`font-bold ${points[player.id] > 0 ? 'text-green-600' : points[player.id] < 0 ? 'text-red-600' : ''}`}>
                              {points[player.id] > 0 ? '+' : ''}{points[player.id]}
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </TabsContent>
                ))}
              </Tabs>
            </CardContent>
          </Card>

          {/* New Game */}
          <Button
            onClick={() => {
              setPhase('setup');
              setHolesSetup(false);
              setPlayers([
                { id: '1', name: '' },
                { id: '2', name: '' },
                { id: '3', name: '' },
              ]);
            }}
            className="w-full bg-green-600 hover:bg-green-700"
            size="lg"
          >
            Play Again
          </Button>
        </div>
      </div>
    );
  }
}
