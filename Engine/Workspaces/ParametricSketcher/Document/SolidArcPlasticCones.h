/*============================================================================================================================================
                                                    SOLIDARCPLASTICCONES.H
============================================================================================================================================*/
// 🧩 Parametric B-rep plastic cone props researched from manufacturer CAD callouts & MUTCD / UK / sports training specs

#pragma once

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"

namespace Frontier::Workspaces::Sketcher
{

[[nodiscard]] std::vector<ModularComponentDescriptor> QueryPlasticConeDescriptors();

void PopulatePlasticConeDocument(SketcherDocument& Document, std::string& OutDiagnostic);

} // namespace Frontier::Workspaces::Sketcher
