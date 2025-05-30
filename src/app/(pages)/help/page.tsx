"use client";

import React from "react";
import { Icon } from "@iconify/react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

const AppDescriptionPage = () => {
  return (
    <div className="flex flex-col space-y-8 p-6">
      {/* Page Header */}
      <div className="flex flex-col space-y-2">
        <h1 className="text-3xl font-bold text-gray-900">
          About This Application
        </h1>
        <p className="text-lg text-gray-600">
          Learn about the features and capabilities of our RTDE cobot management
          system with 3D trajectory visualization
        </p>
      </div>

      {/* App Overview */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon icon="bi:robot" className="text-teal-600" width={24} />
            <span>Application Overview</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <p className="text-gray-700 leading-relaxed">
            This is a comprehensive RTDE (Real-Time Data Exchange) cobot
            management system designed to help organizations monitor, control,
            and optimize their collaborative robot operations. The application
            provides real-time communication with Universal Robots using the
            RTDE protocol, advanced 3D trajectory visualization, user
            management, and operational controls for industrial automation
            environments.
          </p>
        </CardContent>
      </Card>

      {/* 3D Visualization Features */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon icon="lucide:box" className="text-cyan-600" width={24} />
            <span>3D Trajectory Visualization</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:move-3d"
                  className="text-cyan-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">3D Trajectory Interface</h4>
                  <p className="text-sm text-gray-600">
                    Interactive 3D workspace visualization showing robot
                    trajectory points
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:route"
                  className="text-blue-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Trajectory Planning</h4>
                  <p className="text-sm text-gray-600">
                    Visual path planning and trajectory point management in 3D
                    space
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:eye"
                  className="text-purple-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Real-time Tracking</h4>
                  <p className="text-sm text-gray-600">
                    Live visualization of robot end-effector position and
                    movement paths
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:layers"
                  className="text-orange-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Workspace Boundaries</h4>
                  <p className="text-sm text-gray-600">
                    Visual representation of robot workspace limits and safety
                    zones
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:target"
                  className="text-green-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Waypoint Management</h4>
                  <p className="text-sm text-gray-600">
                    Interactive waypoint creation in 3D environment
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:camera"
                  className="text-pink-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Multiple View Angles</h4>
                  <p className="text-sm text-gray-600">
                    Adjustable camera angles and zoom for optimal trajectory
                    visualization
                  </p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* System Architecture */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon icon="lucide:layers" className="text-indigo-600" width={24} />
            <span>System Architecture</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="p-4 bg-indigo-50 rounded-lg border border-indigo-200">
              <div className="flex items-center space-x-2 mb-3">
                <Icon
                  icon="lucide:monitor"
                  className="text-indigo-600"
                  width={20}
                />
                <h4 className="font-semibold text-indigo-800">
                  RTDE_COBOT Frontend
                </h4>
              </div>
              <ul className="text-sm text-indigo-700 space-y-2">
                <li>• Next.js 14 with TypeScript</li>
                <li>• Real-time dashboard interface</li>
                <li>• 3D trajectory visualization engine</li>
                <li>• User authentication & role management</li>
                <li>• Responsive mobile-first design</li>
                <li>• WebGL-based 3D rendering</li>
              </ul>
            </div>

            <div className="p-4 bg-purple-50 rounded-lg border border-purple-200">
              <div className="flex items-center space-x-2 mb-3">
                <Icon
                  icon="lucide:server"
                  className="text-purple-600"
                  width={20}
                />
                <h4 className="font-semibold text-purple-800">
                  cobot_control_backend
                </h4>
              </div>
              <ul className="text-sm text-purple-700 space-y-2">
                <li>• RESTful API server</li>
                <li>• RTDE protocol implementation</li>
                <li>• Real-time robot communication</li>
                <li>• Trajectory data processing</li>
                <li>• Database management</li>
                <li>• WebSocket connections for live data</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* RTDE Features */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon icon="lucide:radio" className="text-emerald-600" width={24} />
            <span>RTDE Protocol Features</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:activity"
                  className="text-emerald-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Real-Time Data Exchange</h4>
                  <p className="text-sm text-gray-600">
                    Direct communication with Universal Robots controllers for
                    live data streaming
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:gauge"
                  className="text-blue-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Performance Monitoring</h4>
                  <p className="text-sm text-gray-600">
                    Joint positions, velocities, forces, and robot status
                    monitoring
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:zap"
                  className="text-yellow-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Low Latency Control</h4>
                  <p className="text-sm text-gray-600">
                    High-frequency data exchange for precise robot control and
                    trajectory tracking
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:shield"
                  className="text-red-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Safety Monitoring</h4>
                  <p className="text-sm text-gray-600">
                    Real-time safety status and emergency stop capabilities
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:database"
                  className="text-cyan-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Trajectory Data Logging</h4>
                  <p className="text-sm text-gray-600">
                    Historical trajectory data storage and 3D path analysis
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:settings-2"
                  className="text-purple-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Custom Configurations</h4>
                  <p className="text-sm text-gray-600">
                    Configurable RTDE variables, update frequencies, and
                    trajectory parameters
                  </p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Key Features */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon icon="lucide:star" className="text-yellow-500" width={24} />
            <span>Key Features</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="space-y-4">
              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:users"
                  className="text-blue-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">User Management</h4>
                  <p className="text-sm text-gray-600">
                    Admin and operator role management with secure
                    authentication
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="bi:robot"
                  className="text-green-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Cobot Monitoring</h4>
                  <p className="text-sm text-gray-600">
                    Real-time monitoring and control of Universal Robots via
                    RTDE
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:shield-check"
                  className="text-purple-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Security</h4>
                  <p className="text-sm text-gray-600">
                    JWT-based authentication with role-based access control
                  </p>
                </div>
              </div>
            </div>

            <div className="space-y-4">
              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:bar-chart"
                  className="text-orange-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Analytics</h4>
                  <p className="text-sm text-gray-600">
                    Performance metrics and trajectory analysis from RTDE data
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:smartphone"
                  className="text-pink-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">Mobile Responsive</h4>
                  <p className="text-sm text-gray-600">
                    Optimized for desktop, tablet, and mobile devices
                  </p>
                </div>
              </div>

              <div className="flex items-start space-x-3">
                <Icon
                  icon="lucide:settings"
                  className="text-gray-500 mt-1"
                  width={20}
                />
                <div>
                  <h4 className="font-semibold">3D Configuration</h4>
                  <p className="text-sm text-gray-600">
                    Flexible RTDE configuration and 3D visualization settings
                  </p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* User Roles */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon
              icon="lucide:user-check"
              className="text-teal-600"
              width={24}
            />
            <span>User Roles</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid md:grid-cols-2 gap-6">
            <div className="p-4 bg-blue-50 rounded-lg">
              <div className="flex items-center space-x-2 mb-2">
                <Icon
                  icon="lucide:crown"
                  className="text-blue-600"
                  width={20}
                />
                <h4 className="font-semibold text-blue-800">Administrator</h4>
              </div>
              <ul className="text-sm text-blue-700 space-y-1">
                <li>• Manage users and permissions</li>
                <li>• Configure RTDE connection parameters</li>
                <li>• View all operational data</li>
                <li>• System maintenance and updates</li>
                <li>• Robot safety and emergency controls</li>
                <li>• Generate operational reports</li>
                <li>• Manage 3D trajectory configurations</li>
              </ul>
            </div>

            <div className="p-4 bg-green-50 rounded-lg">
              <div className="flex items-center space-x-2 mb-2">
                <Icon
                  icon="lucide:user"
                  className="text-green-600"
                  width={20}
                />
                <h4 className="font-semibold text-green-800">Operator</h4>
              </div>
              <ul className="text-sm text-green-700 space-y-1">
                <li>• Monitor robot operations and status</li>
                <li>• View real-time RTDE data streams</li>
                <li>• Control assigned robots within limits</li>
                <li>• View 3D trajectory visualizations</li>
                <li>• Basic robot parameter adjustments</li>
                <li>• Access trajectory planning interface</li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Technical Stack */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon icon="lucide:code" className="text-purple-600" width={24} />
            <span>Technical Stack</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-6">
            {/* Frontend */}
            <div>
              <h4 className="font-semibold text-gray-800 mb-3 flex items-center">
                <Icon icon="lucide:monitor" className="mr-2" width={20} />
                Frontend (RTDE_COBOT)
              </h4>
              <div className="grid md:grid-cols-5 gap-4">
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="logos:nextjs-icon"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">Next.js 14</h5>
                  <p className="text-xs text-gray-600">React Framework</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="logos:typescript-icon"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">TypeScript</h5>
                  <p className="text-xs text-gray-600">Type Safety</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="logos:tailwindcss-icon"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">Tailwind CSS</h5>
                  <p className="text-xs text-gray-600">Styling</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="simple-icons:threedotjs"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">Three.js</h5>
                  <p className="text-xs text-gray-600">3D Graphics</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="simple-icons:socketdotio"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">WebSocket</h5>
                  <p className="text-xs text-gray-600">Real-time</p>
                </div>
              </div>
            </div>

            {/* Backend */}
            <div>
              <h4 className="font-semibold text-gray-800 mb-3 flex items-center">
                <Icon icon="lucide:server" className="mr-2" width={20} />
                Backend (cobot_control_backend)
              </h4>
              <div className="grid md:grid-cols-5 gap-4">
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="logos:python"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">Python</h5>
                  <p className="text-xs text-gray-600">Core Language</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="logos:nestjs"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">NestJS</h5>
                  <p className="text-xs text-gray-600">API Framework</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="simple-icons:postgresql"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">PostgreSQL</h5>
                  <p className="text-xs text-gray-600">Database</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="simple-icons:typeorm"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">TypeORM</h5>
                  <p className="text-xs text-gray-600">ORM</p>
                </div>
                <div className="text-center p-3 bg-gray-50 rounded-lg">
                  <Icon
                    icon="mdi:robot-industrial"
                    width={28}
                    className="mx-auto mb-2"
                  />
                  <h5 className="font-medium text-sm">RTDE</h5>
                  <p className="text-xs text-gray-600">Robot Protocol</p>
                </div>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Getting Started */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon icon="lucide:rocket" className="text-green-600" width={24} />
            <span>Getting Started</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            <div className="flex items-start space-x-3">
              <div className="bg-teal-100 text-teal-800 rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold">
                1
              </div>
              <div>
                <h4 className="font-semibold">Setup Backend</h4>
                <p className="text-sm text-gray-600">
                  Configure the cobot_control_backend with your robot's IP
                  address and RTDE settings
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="bg-teal-100 text-teal-800 rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold">
                2
              </div>
              <div>
                <h4 className="font-semibold">Sign In</h4>
                <p className="text-sm text-gray-600">
                  Use your credentials to access the RTDE_COBOT dashboard
                </p>
              </div>
            </div>

            <div className="flex items-start space-x-3">
              <div className="bg-teal-100 text-teal-800 rounded-full w-6 h-6 flex items-center justify-center text-sm font-semibold">
                3
              </div>
              <div>
                <h4 className="font-semibold">Connect & Visualize</h4>
                <p className="text-sm text-gray-600">
                  Establish RTDE connection and start monitoring with 3D
                  trajectory visualization
                </p>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Support */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Icon
              icon="lucide:help-circle"
              className="text-blue-600"
              width={24}
            />
            <span>Support & Contact</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-3">
            <p className="text-gray-700">
              Need help with RTDE configuration, 3D trajectory setup, or have
              questions about the system? Our development team is here to assist
              you.
            </p>
            <div className="flex flex-col space-y-2">
              <div className="flex items-center space-x-2">
                <Icon icon="lucide:mail" className="text-gray-500" width={16} />
                <a
                  href="mailto:diamandouj@gmail.com"
                  className="text-sm text-blue-600 hover:text-blue-800 hover:underline transition-colors"
                >
                  diamandouj@gmail.com
                </a>
              </div>
              <div className="flex items-center space-x-2">
                <Icon
                  icon="lucide:github"
                  className="text-gray-500"
                  width={16}
                />
                <a
                  href="https://github.com/dhia-eddine"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="text-sm text-blue-600 hover:text-blue-800 hover:underline transition-colors"
                >
                  github.com/dhia-eddine
                </a>
              </div>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
};

export default AppDescriptionPage;
