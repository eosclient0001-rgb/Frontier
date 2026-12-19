/*============================================================================================================================================
                                                  SOLIDARCFACTORYEQUIPMENT.H
============================================================================================================================================*/
// 🧩 Parametric B-rep mega-factory cranes, ISO 14122 access systems & plant props (researched from CMAA / DIN 15401 / EN ISO 14122 / IEC 61439)

#pragma once

#include "Engine/Workspaces/ParametricSketcher/Document/SolidArcModularComponent.h"

namespace Frontier::Workspaces::Sketcher
{

[[nodiscard]] std::vector<ModularComponentDescriptor> QueryFactoryEquipmentDescriptors();

void PopulateFactoryEquipmentDocument(SketcherDocument& Document, std::string& OutDiagnostic);

} // namespace Frontier::Workspaces::Sketcher
