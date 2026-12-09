#===========================================================================================================================================
                                             GROUND NETWORK VALIDATION HOST (EXHIBIT BUILDFILE)
                                     ------------------------------------------------------------------
                 Compiles the ground network generator with the validation host into one headless target.
============================================================================================================================================

cmake_minimum_required(VERSION 3.20)
project(FrontierGroundNetworkExhibit CXX)

set(CMAKE_CXX_STANDARD 20)
set(CMAKE_CXX_STANDARD_REQUIRED ON)

get_filename_component(FRONTIER_ROOT "${CMAKE_CURRENT_SOURCE_DIR}/../../Frontier" ABSOLUTE)

add_executable(GroundNetworkValidation
    Code/GroundNetworkValidation.cpp
    ${FRONTIER_ROOT}/Engine/Scene/GroundNetwork.cpp)

target_include_directories(GroundNetworkValidation PRIVATE ${FRONTIER_ROOT})

if(MSVC)
    target_compile_options(GroundNetworkValidation PRIVATE /W4 /WX)
else()
    target_compile_options(GroundNetworkValidation PRIVATE -Wall -Wextra -Werror)
endif()
