"use client"

import { useState, useEffect } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Search, Play, Clock, FileText, Filter, Trash2, Grid3X3, List, BarChart3, BookOpen, CheckCircle2 } from "lucide-react"
import { SimuladoExecutor } from "./simulado-executor"
import { storageService, type SimuladoResult } from "@/lib/storage"
import type { Simulado } from "@/types"
import { v4 as uuidv4 } from "uuid"

// Categorias organizadas conforme as matérias do MPSE
const CATEGORIES = {
  "Língua Portuguesa": ["Língua Portuguesa", "Português"],
  "Noções de Legislação": ["Legislação", "Direito"],
  "Noções de Direitos Humanos": ["Direitos Humanos", "Direito Internacional"],
  "Engenharia de Software": ["Engenharia de Software", "Metodologias", "Metodologias Ágeis"],
  "Programação e Frameworks": ["Programação", "Frameworks", "Ferramentas"],
  "Arquitetura de Software": ["Arquitetura", "Design Patterns"],
  "DevOps e Infraestrutura": ["DevOps", "CI/CD", "Infraestrutura"],
  "Segurança da Informação": ["Segurança", "LGPD", "Cibersegurança"],
  "Banco de Dados": ["Banco de Dados", "Armazenamento", "SQL"],
  "Computação em Nuvem": ["Cloud", "AWS", "Azure", "Nuvem"],
  "Inteligência Artificial": ["IA", "Machine Learning", "Ciência de Dados"],
  "Governança de TI": ["Governança", "Gestão", "ITIL", "COBIT"],
  "Acessibilidade Digital": ["Acessibilidade", "UX", "Interface"]
}

export function SimuladoViewer() {
  const [searchTerm, setSearchTerm] = useState("")
  const [filterDifficulty, setFilterDifficulty] = useState("all")
  const [filterCategory, setFilterCategory] = useState("all")
  const [viewMode, setViewMode] = useState<"grid" | "grouped">("grouped")
  const [simulados, setSimulados] = useState<Simulado[]>([])
  const [currentSimulado, setCurrentSimulado] = useState<Simulado | null>(null)
  const [isExecuting, setIsExecuting] = useState(false)
  const [simuladoResults, setSimuladoResults] = useState<
    Record<string, { bestScore: number | null; attempts: number }>
  >({})

  const getCategoryForSimulado = (simulado: Simulado): string => {
    for (const [category, keywords] of Object.entries(CATEGORIES)) {
      if (keywords.some(keyword => 
        simulado.subject.toLowerCase().includes(keyword.toLowerCase()) ||
        simulado.title.toLowerCase().includes(keyword.toLowerCase())
      )) {
        return category
      }
    }
    return "Outros"
  }

  const getBestScore = async (simuladoId: string) => {
    try {
      const results = await storageService.getResultsBySimuladoId(simuladoId)
      return results.length > 0 ? Math.max(...results.map((r) => r.score)) : null
    } catch (error) {
      console.error("Erro ao buscar resultados:", error)
      return null
    }
  }

  const getAttempts = async (simuladoId: string) => {
    try {
      const results = await storageService.getResultsBySimuladoId(simuladoId)
      return results.length
    } catch (error) {
      console.error("Erro ao buscar tentativas:", error)
      return 0
    }
  }

  const loadSimuladoResults = async (simulados: Simulado[]) => {
    const results: Record<string, { bestScore: number | null; attempts: number }> = {}

    for (const simulado of simulados) {
      const [bestScore, attempts] = await Promise.all([getBestScore(simulado.id), getAttempts(simulado.id)])
      results[simulado.id] = { bestScore, attempts }
    }

    setSimuladoResults(results)
  }

  useEffect(() => {
    loadSimulados()
  }, [])

  const loadSimulados = async () => {
    const savedSimulados = await storageService.getSimulados()
    setSimulados(savedSimulados)
    await loadSimuladoResults(savedSimulados)
  }

  const filteredSimulados = simulados.filter((simulado) => {
    const matchesSearch =
      simulado.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
      simulado.subject.toLowerCase().includes(searchTerm.toLowerCase())
    const matchesDifficulty = filterDifficulty === "all" || simulado.difficulty === filterDifficulty
    const matchesCategory = filterCategory === "all" || getCategoryForSimulado(simulado) === filterCategory
    return matchesSearch && matchesDifficulty && matchesCategory
  })

  const groupedSimulados = filteredSimulados.reduce((groups, simulado) => {
    const category = getCategoryForSimulado(simulado)
    if (!groups[category]) {
      groups[category] = []
    }
    groups[category].push(simulado)
    return groups
  }, {} as Record<string, Simulado[]>)

  // Estatísticas por categoria
  const getCategoryStats = (category: string) => {
    const categorySimulados = groupedSimulados[category] || []
    const totalSimulados = categorySimulados.length
    const completedSimulados = categorySimulados.filter(s => simuladoResults[s.id]?.bestScore !== null).length
    const avgScore = categorySimulados
      .map(s => simuladoResults[s.id]?.bestScore)
      .filter(score => score !== null && score !== undefined)
      .reduce((sum, score) => sum + score!, 0) / (completedSimulados || 1)
    
    return { totalSimulados, completedSimulados, avgScore: isNaN(avgScore) ? 0 : avgScore }
  }

  const handleStartSimulado = (simulado: Simulado) => {
    setCurrentSimulado(simulado)
    setIsExecuting(true)
  }

  const handleSimuladoComplete = async (score: number, answers: number[]) => {
    if (!currentSimulado) return

    const result: SimuladoResult = {
      id: uuidv4(),
      simuladoId: currentSimulado.id,
      score,
      answers,
      completedAt: new Date(),
      timeSpent: currentSimulado.timeLimit * 60, // Simplificado
    }

    await storageService.saveResult(result)
    setIsExecuting(false)
    setCurrentSimulado(null)
    await loadSimulados() // Recarregar para atualizar estatísticas
  }

  const handleExitSimulado = () => {
    setIsExecuting(false)
    setCurrentSimulado(null)
  }

  const handleDeleteSimulado = async (id: string) => {
    if (confirm("Tem certeza que deseja excluir este simulado?")) {
      await storageService.deleteSimulado(id)
      await loadSimulados()
    }
  }

  const getSimuladoResults = (simuladoId: string) => {
    return storageService.getResultsBySimuladoId(simuladoId)
  }

  const getDifficultyColor = (difficulty: string) => {
    switch (difficulty) {
      case "easy":
        return "bg-green-100 text-green-800"
      case "medium":
        return "bg-yellow-100 text-yellow-800"
      case "hard":
        return "bg-red-100 text-red-800"
      default:
        return "bg-gray-100 text-gray-800"
    }
  }

  const getDifficultyLabel = (difficulty: string) => {
    switch (difficulty) {
      case "easy":
        return "Fácil"
      case "medium":
        return "Médio"
      case "hard":
        return "Difícil"
      default:
        return difficulty
    }
  }

  if (isExecuting && currentSimulado) {
    return (
      <SimuladoExecutor simulado={currentSimulado} onComplete={handleSimuladoComplete} onExit={handleExitSimulado} />
    )
  }

  return (
    <div className="space-y-6">
      {/* Filtros e Busca */}
      <Card>
        <CardHeader>
          <div className="flex justify-between items-center">
            <div>
              <CardTitle>Meus Simulados</CardTitle>
              <CardDescription>Gerencie e acesse todos os seus simulados organizados por matéria</CardDescription>
            </div>
            <div className="flex items-center space-x-2">
              <Button
                variant={viewMode === "grouped" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("grouped")}
              >
                <List className="h-4 w-4 mr-2" />
                Agrupado
              </Button>
              <Button
                variant={viewMode === "grid" ? "default" : "outline"}
                size="sm"
                onClick={() => setViewMode("grid")}
              >
                <Grid3X3 className="h-4 w-4 mr-2" />
                Grade
              </Button>
            </div>
          </div>
        </CardHeader>
        <CardContent>
          <div className="flex flex-col lg:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 h-4 w-4 text-gray-400" />
              <Input
                placeholder="Buscar simulados..."
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                className="pl-10"
              />
            </div>
            <Select value={filterCategory} onValueChange={setFilterCategory}>
              <SelectTrigger className="w-full lg:w-64">
                <BookOpen className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Filtrar por matéria" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as matérias</SelectItem>
                {Object.keys(CATEGORIES).map(category => (
                  <SelectItem key={category} value={category}>{category}</SelectItem>
                ))}
                <SelectItem value="Outros">Outros</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filterDifficulty} onValueChange={setFilterDifficulty}>
              <SelectTrigger className="w-full lg:w-48">
                <Filter className="h-4 w-4 mr-2" />
                <SelectValue placeholder="Filtrar por dificuldade" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas as dificuldades</SelectItem>
                <SelectItem value="easy">Fácil</SelectItem>
                <SelectItem value="medium">Médio</SelectItem>
                <SelectItem value="hard">Difícil</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardContent>
      </Card>

      {/* Resumo Estatístico */}
      {searchTerm === "" && filterCategory === "all" && filterDifficulty === "all" && simulados.length > 0 && (
        <Card className="bg-gradient-to-r from-blue-50 to-indigo-50 border-blue-200">
          <CardContent className="pt-6">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              <div className="text-center">
                <div className="text-2xl font-bold text-blue-600">{simulados.length}</div>
                <div className="text-sm text-gray-600">Total de Simulados</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-green-600">
                  {Object.keys(groupedSimulados).length}
                </div>
                <div className="text-sm text-gray-600">Matérias</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-orange-600">
                  {Object.values(simuladoResults).filter(r => r.bestScore !== null).length}
                </div>
                <div className="text-sm text-gray-600">Concluídos</div>
              </div>
              <div className="text-center">
                <div className="text-2xl font-bold text-purple-600">
                  {Object.values(simuladoResults).reduce((total, r) => total + r.attempts, 0)}
                </div>
                <div className="text-sm text-gray-600">Total de Tentativas</div>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {/* Lista de Simulados */}
      {viewMode === "grouped" ? (
        <div className="space-y-6">
          {Object.entries(groupedSimulados)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([category, categorySimulados]) => {
              const stats = getCategoryStats(category)
              return (
                <Card key={category} className="border-l-4 border-l-blue-500">
                  <CardHeader>
                    <div className="flex justify-between items-center">
                      <div>
                        <CardTitle className="text-xl flex items-center gap-2">
                          <BookOpen className="h-5 w-5 text-blue-600" />
                          {category}
                        </CardTitle>
                        <CardDescription>
                          {stats.totalSimulados} simulado{stats.totalSimulados !== 1 ? 's' : ''}
                          {stats.completedSimulados > 0 && (
                            <> • {stats.completedSimulados} realizado{stats.completedSimulados !== 1 ? 's' : ''} • Média: {stats.avgScore.toFixed(1)}%</>
                          )}
                        </CardDescription>
                      </div>
                      <div className="flex items-center space-x-2">
                        <Badge variant="secondary" className="flex items-center gap-1">
                          <BarChart3 className="h-3 w-3" />
                          {((stats.completedSimulados / stats.totalSimulados) * 100).toFixed(0)}% concluído
                        </Badge>
                      </div>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                      {categorySimulados.map((simulado) => {
                        const bestScore = simuladoResults[simulado.id]?.bestScore
                        const attempts = simuladoResults[simulado.id]?.attempts || 0

                        return (
                          <Card key={simulado.id} className="hover:shadow-md transition-shadow border-l-2 border-l-gray-200">
                            <CardHeader className="pb-2">
                              <div className="flex justify-between items-start">
                                <div className="space-y-1 flex-1">
                                  <CardTitle className="text-base">{simulado.title}</CardTitle>
                                  <CardDescription className="text-xs">{simulado.description}</CardDescription>
                                </div>
                                <div className="flex items-center space-x-2">
                                  {bestScore !== null && (
                                    <Badge variant="outline" className="text-green-700 border-green-300">
                                      <CheckCircle2 className="h-3 w-3 mr-1" />
                                      {bestScore}%
                                    </Badge>
                                  )}
                                  <Badge className={getDifficultyColor(simulado.difficulty)} variant="secondary">
                                    {getDifficultyLabel(simulado.difficulty)}
                                  </Badge>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => handleDeleteSimulado(simulado.id)}
                                    className="text-red-600 hover:text-red-700 h-6 w-6 p-0"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </Button>
                                </div>
                              </div>
                            </CardHeader>
                            <CardContent className="pt-2 space-y-3">
                              <div className="flex items-center justify-between text-xs text-gray-600">
                                <div className="flex items-center space-x-3">
                                  <div className="flex items-center space-x-1">
                                    <FileText className="h-3 w-3" />
                                    <span>{simulado.questions.length} questões</span>
                                  </div>
                                  <div className="flex items-center space-x-1">
                                    <Clock className="h-3 w-3" />
                                    <span>{simulado.timeLimit} min</span>
                                  </div>
                                </div>
                                {attempts > 0 && (
                                  <span className="text-xs text-blue-600">
                                    {attempts} tentativa{attempts !== 1 ? "s" : ""}
                                  </span>
                                )}
                              </div>

                              <Button 
                                className="w-full" 
                                size="sm" 
                                onClick={() => handleStartSimulado(simulado)}
                                variant={bestScore !== null ? "outline" : "default"}
                              >
                                <Play className="h-3 w-3 mr-2" />
                                {bestScore !== null ? "Refazer" : "Iniciar"}
                              </Button>
                            </CardContent>
                          </Card>
                        )
                      })}
                    </div>
                  </CardContent>
                </Card>
              )
            })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {filteredSimulados.map((simulado) => {
            const bestScore = simuladoResults[simulado.id]?.bestScore
            const attempts = simuladoResults[simulado.id]?.attempts || 0
            const category = getCategoryForSimulado(simulado)

            return (
              <Card key={simulado.id} className="hover:shadow-md transition-shadow">
                <CardHeader>
                  <div className="flex justify-between items-start">
                    <div className="space-y-1 flex-1">
                      <div className="flex items-center gap-2 mb-1">
                        <Badge variant="outline" className="text-xs">{category}</Badge>
                      </div>
                      <CardTitle className="text-lg">{simulado.title}</CardTitle>
                      <CardDescription>{simulado.description}</CardDescription>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Badge className={getDifficultyColor(simulado.difficulty)}>
                        {getDifficultyLabel(simulado.difficulty)}
                      </Badge>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => handleDeleteSimulado(simulado.id)}
                        className="text-red-600 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="flex items-center justify-between text-sm text-gray-600">
                    <div className="flex items-center space-x-4">
                      <div className="flex items-center space-x-1">
                        <FileText className="h-4 w-4" />
                        <span>{simulado.questions.length} questões</span>
                      </div>
                      <div className="flex items-center space-x-1">
                        <Clock className="h-4 w-4" />
                        <span>{simulado.timeLimit} min</span>
                      </div>
                    </div>
                    <Badge variant="outline">{simulado.subject}</Badge>
                  </div>

                  {bestScore !== null && (
                    <div className="p-3 bg-blue-50 rounded-lg">
                      <div className="flex justify-between items-center">
                        <span className="text-sm font-medium text-blue-800">Melhor resultado: {bestScore}%</span>
                        <span className="text-xs text-blue-600">
                          {attempts} tentativa{attempts !== 1 ? "s" : ""}
                        </span>
                      </div>
                    </div>
                  )}

                  <div className="flex space-x-2">
                    <Button className="flex-1" size="sm" onClick={() => handleStartSimulado(simulado)}>
                      <Play className="h-4 w-4 mr-2" />
                      {bestScore !== null ? "Refazer" : "Iniciar"}
                    </Button>
                  </div>

                  <div className="text-xs text-gray-500">
                    Criado em {new Date(simulado.createdAt).toLocaleDateString("pt-BR")}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {filteredSimulados.length === 0 && (
        <Card>
          <CardContent className="text-center py-12">
            <FileText className="h-16 w-16 text-gray-400 mx-auto mb-4" />
            <h3 className="text-xl font-medium text-gray-900 mb-2">Nenhum simulado encontrado</h3>
            <p className="text-gray-600 mb-6">
              {searchTerm || filterDifficulty !== "all" || filterCategory !== "all"
                ? "Tente ajustar os filtros de busca ou limpar os filtros aplicados"
                : "Você ainda não criou nenhum simulado"}
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center">
              {(searchTerm || filterDifficulty !== "all" || filterCategory !== "all") && (
                <Button 
                  variant="outline" 
                  onClick={() => {
                    setSearchTerm("")
                    setFilterCategory("all")
                    setFilterDifficulty("all")
                  }}
                >
                  Limpar Filtros
                </Button>
              )}
              <Button onClick={() => (window.location.hash = "#generator")}>
                {simulados.length === 0 ? "Criar Primeiro Simulado" : "Criar Novo Simulado"}
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}
